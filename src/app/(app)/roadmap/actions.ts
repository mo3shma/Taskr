"use server";

import { currentBoardId } from "@/lib/boards";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { roadmapItems, roadmapItemTasks, roadmapNotes, roadmapSuggestions, taskAssignees, tasks, user } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";
import { aiEnabled, aiJson } from "@/lib/ai";
import { loadRoadmap } from "@/lib/roadmap";

const itemSchema = z.object({
  title: z.string().trim().min(1).max(300),
  notes: z.string().max(5000).optional().nullable(),
  periodType: z.enum(["year", "quarter", "month"]),
  year: z.coerce.number().int().min(2000).max(2100),
  period: z.coerce.number().int().min(0).max(12),
  status: z.enum(["planned", "active", "done", "dropped"]).optional(),
  projectId: z.string().uuid().optional().nullable(),
});

function normPeriod(t: "year" | "quarter" | "month", p: number) {
  if (t === "year") return 0;
  if (t === "quarter") return Math.min(4, Math.max(1, p));
  return Math.min(12, Math.max(1, p));
}

export async function createItem(fd: FormData) {
  const u = await requireEditor(fd);
  const d = itemSchema.parse({ ...Object.fromEntries(fd), projectId: fd.get("projectId") || null });
  await db.insert(roadmapItems).values({ ...d, boardId: await currentBoardId(), notes: d.notes || null, period: normPeriod(d.periodType, d.period), createdBy: u.id });
  revalidatePath("/roadmap");
}

export async function updateItem(fd: FormData) {
  await requireEditor(fd);
  const id = z.string().uuid().parse(fd.get("id"));
  const d = z.object({
    title: z.string().trim().min(1).max(300),
    notes: z.string().max(5000).optional(),
    status: z.enum(["planned", "active", "done", "dropped"]),
  }).parse(Object.fromEntries(fd));
  await db.update(roadmapItems).set({ title: d.title, notes: d.notes || null, status: d.status, updatedAt: new Date() }).where(eq(roadmapItems.id, id));
  const ids = fd.getAll("taskIds").map(String).filter(Boolean);
  await db.delete(roadmapItemTasks).where(eq(roadmapItemTasks.itemId, id));
  if (ids.length) await db.insert(roadmapItemTasks).values(ids.map((taskId) => ({ itemId: id, taskId }))).onConflictDoNothing();
  revalidatePath("/roadmap");
}

export async function deleteItem(fd: FormData) {
  await requireEditor(fd);
  await db.delete(roadmapItems).where(eq(roadmapItems.id, z.string().uuid().parse(fd.get("id"))));
  revalidatePath("/roadmap");
}

// ---------- AI ----------
type Sug = {
  action: "create" | "update" | "delete";
  itemId?: string;
  title?: string;
  notes?: string;
  periodType?: "year" | "quarter" | "month";
  period?: number;
  status?: "planned" | "active" | "done" | "dropped";
  taskIds?: string[];
  rationale?: string;
};
type AiOut = { analysis?: string; notes?: string; suggestions?: Sug[] };

const SYSTEM = `You are a delivery planner for a product team. You turn a project's tasks into a clear yearly, quarterly and monthly roadmap.
Reply ONLY with JSON: {"analysis": string (3 to 5 bullet lines, each starting with "- ", max 20 words each: on track, risks, gaps), "notes": string (2 to 4 bullet lines, each starting with "- ", max 20 words each), "suggestions": [{"action":"create"|"update"|"delete","itemId"?:string (existing items only),"title":string,"notes"?:string,"periodType":"year"|"quarter"|"month","period":number (year 0, quarter 1-4, month 1-12),"status"?:"planned"|"active"|"done"|"dropped","taskIds"?:string[] (only ids from the task list),"rationale":string}]}.
Max 12 suggestions. Prefer concrete, outcome-based titles. Never invent task ids.`;

export async function runAiReview(fd: FormData) {
  await requireEditor(fd);
  const boardId = await currentBoardId();
  if (!aiEnabled()) return;
  const year = z.coerce.number().int().parse(fd.get("year"));
  const projectId = (fd.get("projectId") as string) || null;
  const mode = fd.get("mode") === "draft" ? "draft" : "review";

  const open = await db
    .select({
      id: tasks.id, title: tasks.title, section: tasks.section, status: tasks.status, priority: tasks.priority,
      due: tasks.dueEnd,
      who: sql<string | null>`(select string_agg(u.name, ', ') from ${taskAssignees} ta join ${user} u on u.id = ta.user_id where ta.task_id = tasks.id and ta.role = 'assignee')`,
    })
    .from(tasks)
    .where(and(eq(tasks.boardId, boardId), ne(tasks.status, "done"), sql`${tasks.parentId} is null`, projectId ? eq(tasks.projectId, projectId) : sql`true`))
    .orderBy(sql`${tasks.dueEnd} asc nulls last`)
    .limit(120);
  const counts = await db
    .select({ status: tasks.status, n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.boardId, boardId), sql`${tasks.parentId} is null`, projectId ? eq(tasks.projectId, projectId) : sql`true`))
    .groupBy(tasks.status);
  const items = await loadRoadmap(year, projectId, boardId);

  const prompt = JSON.stringify({
    mode,
    year,
    today: new Date().toISOString().slice(0, 10),
    taskCountsByStatus: counts,
    openTasks: open,
    existingRoadmap: items.map((i) => ({ id: i.id, title: i.title, periodType: i.periodType, period: i.period, status: i.status, progress: `${i.done}/${i.total}` })),
    ask: mode === "draft" ? "Draft a roadmap for this year from the open tasks, grouping them into outcomes by quarter and month." : "Review the existing roadmap against the tasks: analyse risks and propose edits.",
  });

  const out = await aiJson<AiOut>(SYSTEM, prompt);
  const validTasks = new Set(open.map((t) => t.id));
  const validItems = new Set(items.map((i) => i.id));
  const sugs = (out.suggestions ?? []).slice(0, 12).filter((s) => s.action === "create" || (s.itemId && validItems.has(s.itemId)));
  if (sugs.length) {
    await db.insert(roadmapSuggestions).values(
      sugs.map((s) => ({
        projectId, year, boardId, rationale: s.rationale?.slice(0, 1000) ?? null,
        payload: { ...s, taskIds: (s.taskIds ?? []).filter((id) => validTasks.has(id)) },
      })),
    );
  }
  const notes: { kind: string; body: string }[] = [];
  if (out.analysis) notes.push({ kind: "analysis", body: out.analysis.slice(0, 6000) });
  if (out.notes) notes.push({ kind: "ai_notes", body: out.notes.slice(0, 6000) });
  if (notes.length) await db.insert(roadmapNotes).values(notes.map((n) => ({ ...n, projectId, year, boardId })));
  revalidatePath("/roadmap");
}

export async function decideSuggestion(fd: FormData) {
  const u = await requireEditor(fd);
  const id = z.string().uuid().parse(fd.get("id"));
  const accept = fd.get("decision") === "accept";
  const [s] = await db.select().from(roadmapSuggestions).where(eq(roadmapSuggestions.id, id));
  if (!s || s.status !== "pending") return;
  if (accept) {
    const p = s.payload as Sug;
    if (p.action === "create" && p.title && p.periodType) {
      const [row] = await db.insert(roadmapItems).values({
        projectId: s.projectId, boardId: s.boardId, title: p.title.slice(0, 300), notes: p.notes ?? null, periodType: p.periodType, year: s.year,
        period: normPeriod(p.periodType, p.period ?? 0), status: p.status ?? "planned", createdBy: u.id,
      }).returning({ id: roadmapItems.id });
      if (p.taskIds?.length) await db.insert(roadmapItemTasks).values(p.taskIds.map((taskId) => ({ itemId: row.id, taskId }))).onConflictDoNothing();
    } else if (p.action === "update" && p.itemId) {
      await db.update(roadmapItems).set({
        ...(p.title ? { title: p.title.slice(0, 300) } : {}),
        ...(p.notes !== undefined ? { notes: p.notes } : {}),
        ...(p.status ? { status: p.status } : {}),
        updatedAt: new Date(),
      }).where(eq(roadmapItems.id, p.itemId));
      if (p.taskIds?.length) await db.insert(roadmapItemTasks).values(p.taskIds.map((taskId) => ({ itemId: p.itemId!, taskId }))).onConflictDoNothing();
    } else if (p.action === "delete" && p.itemId) {
      await db.delete(roadmapItems).where(eq(roadmapItems.id, p.itemId));
    }
  }
  await db.update(roadmapSuggestions).set({ status: accept ? "accepted" : "rejected" }).where(eq(roadmapSuggestions.id, id));
  revalidatePath("/roadmap");
}

export async function clearNotes(fd: FormData) {
  await requireEditor(fd);
  const ids = fd.getAll("id").map(String);
  if (ids.length) await db.delete(roadmapNotes).where(inArray(roadmapNotes.id, ids));
  revalidatePath("/roadmap");
}

// ---------- interactive lanes (called from client components) ----------
export async function moveItem(input: { id: string; periodType: "year" | "quarter" | "month"; period: number }) {
  await requireEditor();
  const d = z.object({ id: z.string().uuid(), periodType: z.enum(["year", "quarter", "month"]), period: z.number().int().min(0).max(12) }).parse(input);
  await db.update(roadmapItems).set({ periodType: d.periodType, period: normPeriod(d.periodType, d.period), updatedAt: new Date() }).where(eq(roadmapItems.id, d.id));
  revalidatePath("/roadmap");
}

export async function quickCreateItem(input: { title: string; projectId: string | null; year: number; periodType: "year" | "quarter" | "month"; period: number; taskId?: string }) {
  const u = await requireEditor();
  const d = z.object({
    title: z.string().trim().min(1).max(300), projectId: z.string().uuid().nullable(), year: z.number().int().min(2000).max(2100),
    periodType: z.enum(["year", "quarter", "month"]), period: z.number().int().min(0).max(12), taskId: z.string().uuid().optional(),
  }).parse(input);
  const [row] = await db.insert(roadmapItems).values({
    boardId: await currentBoardId(), projectId: d.projectId, title: d.title, year: d.year, periodType: d.periodType,
    period: normPeriod(d.periodType, d.period), createdBy: u.id,
  }).returning({ id: roadmapItems.id });
  if (d.taskId) await db.insert(roadmapItemTasks).values({ itemId: row.id, taskId: d.taskId }).onConflictDoNothing();
  revalidatePath("/roadmap");
  return row.id;
}

export async function setItemStatus(input: { id: string; status: "planned" | "active" | "done" | "dropped" }) {
  await requireEditor();
  const d = z.object({ id: z.string().uuid(), status: z.enum(["planned", "active", "done", "dropped"]) }).parse(input);
  await db.update(roadmapItems).set({ status: d.status, updatedAt: new Date() }).where(eq(roadmapItems.id, d.id));
  revalidatePath("/roadmap");
}
