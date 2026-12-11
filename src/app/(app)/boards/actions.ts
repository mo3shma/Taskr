"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { attachments, automations, boardSections, boards, projects, taskAssignees, taskOptionLinks, tasks } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { BOARD_COOKIE } from "@/lib/boards";
import { slugify } from "@/lib/sections";

export async function switchBoard(id: string) {
  await requireUser();
  const boardId = z.uuid().parse(id);
  (await cookies()).set(BOARD_COOKIE, boardId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/", "layout");
}

async function adminOnly() {
  const u = await requireUser();
  if ((u as { role?: string }).role !== "admin") throw new Error("Only an admin can create boards.");
  return u;
}

/** Open (not done) task counts per section of a board, for the wizard. */
export async function previewOpenTasks(boardId: string): Promise<{ key: string; name: string; count: number }[]> {
  await adminOnly();
  const id = z.uuid().parse(boardId);
  const secs = await db.select().from(boardSections).where(eq(boardSections.boardId, id)).orderBy(asc(boardSections.position));
  const rows = await db
    .select({ section: tasks.section, n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.boardId, id), ne(tasks.status, "done")))
    .groupBy(tasks.section);
  const out = secs.map((s) => ({ key: s.key, name: s.name, count: rows.find((r) => r.section === s.key)?.n ?? 0 }));
  const none = rows.find((r) => r.section === null)?.n ?? 0;
  if (none) out.unshift({ key: "none", name: "No section", count: none });
  return out;
}

const chunk = <T,>(a: T[], n = 200) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/**
 * Create a new board (any name). Sections, automation rules and projects are copied from the base board
 * (the one open tasks come from, otherwise the board you are on). Open tasks can be copied or moved.
 */
export async function createBoard(input: {
  name: string;
  year?: number;
  baseBoardId: string;
  carry: "none" | "copy" | "move";
  sections?: string[];
  switchTo?: boolean;
}): Promise<{ ok: boolean; id?: string; carried?: number; error?: string }> {
  const user = await adminOnly();
  const d = z.object({
    name: z.string().trim().min(1).max(80),
    year: z.number().int().min(2000).max(2100).optional(),
    baseBoardId: z.uuid(),
    carry: z.enum(["none", "copy", "move"]),
    sections: z.array(z.string().max(60)).max(100).optional(),
    switchTo: z.boolean().optional(),
  }).safeParse(input);
  if (!d.success) return { ok: false, error: "Give the board a name (up to 80 characters)." };
  const v = d.data;

  const [base] = await db.select().from(boards).where(eq(boards.id, v.baseBoardId));
  if (!base) return { ok: false, error: "Base board not found." };
  if (v.carry === "move" && base.readOnly) return { ok: false, error: "That board is read-only, so tasks can only be copied from it." };

  const all = await db.select({ name: boards.name, slug: boards.slug }).from(boards);
  if (all.some((b) => b.name.trim().toLowerCase() === v.name.toLowerCase())) return { ok: false, error: "A board with this name already exists." };
  let slug = slugify(v.name);
  if (all.some((b) => b.slug === slug)) slug = `${slug}_${all.length + 1}`;
  const year = v.year ?? Number(v.name.match(/(20\d\d)/)?.[1] ?? new Date().getFullYear());

  const [nb] = await db.insert(boards).values({ name: v.name, year, slug, createdBy: user.id }).returning({ id: boards.id });
  const newId = nb.id;

  // sections
  const secs = await db.select().from(boardSections).where(eq(boardSections.boardId, base.id)).orderBy(asc(boardSections.position));
  if (secs.length) await db.insert(boardSections).values(secs.map((s, i) => ({ boardId: newId, key: s.key, name: s.name, color: s.color, position: i })));

  // projects (copied, mapped by old id)
  const projMap = new Map<string, string>();
  const projs = await db.select().from(projects).where(and(eq(projects.boardId, base.id), eq(projects.status, "active")));
  for (const p of projs) {
    const [np] = await db.insert(projects).values({ boardId: newId, name: p.name, description: p.description, status: p.status, color: p.color, createdBy: user.id }).returning({ id: projects.id });
    projMap.set(p.id, np.id);
  }

  // automation rules (copied; they must pass the self-test again before they count as live)
  const autos = await db.select().from(automations).where(eq(automations.boardId, base.id));
  if (autos.length) {
    await db.insert(automations).values(autos.map((a) => ({
      boardId: newId, name: a.name, description: a.description, enabled: a.enabled, trigger: a.trigger, conditions: a.conditions,
      actions: a.actions, templateKey: a.templateKey, createdBy: user.id,
    })));
  }

  // open tasks
  let carried = 0;
  if (v.carry !== "none" && v.sections?.length) {
    const keys = v.sections.filter((k) => k !== "none");
    const conds = [];
    if (keys.length) conds.push(inArray(tasks.section, keys));
    if (v.sections.includes("none")) conds.push(isNull(tasks.section));
    const open = await db.select().from(tasks).where(and(eq(tasks.boardId, base.id), ne(tasks.status, "done"), or(...conds)));
    const ids = new Set(open.map((t) => t.id));
    const picked = open.filter((t) => !t.parentId || ids.has(t.parentId));
    const mapProject = (id: string | null) => (id ? projMap.get(id) ?? null : null);
    if (v.carry === "move") {
      for (const part of chunk(picked)) {
        for (const t of part) {
          await db.update(tasks).set({ boardId: newId, projectId: mapProject(t.projectId), updatedAt: new Date() }).where(eq(tasks.id, t.id));
        }
      }
    } else {
      const idMap = new Map(picked.map((t) => [t.id, crypto.randomUUID()]));
      for (const part of chunk(picked)) {
        await db.insert(tasks).values(part.map((t) => ({
          id: idMap.get(t.id)!, boardId: newId, title: t.title, description: t.description, section: t.section, status: t.status,
          priority: t.priority, taskType: t.taskType, dueStart: t.dueStart, dueEnd: t.dueEnd, projectId: mapProject(t.projectId),
          parentId: t.parentId ? idMap.get(t.parentId) ?? null : null, position: t.position, triage: t.triage, createdBy: user.id,
        })));
      }
      const oldIds = picked.map((t) => t.id);
      for (const part of chunk(oldIds)) {
        const as = await db.select().from(taskAssignees).where(inArray(taskAssignees.taskId, part));
        if (as.length) await db.insert(taskAssignees).values(as.map((a) => ({ taskId: idMap.get(a.taskId)!, userId: a.userId, role: a.role })));
        const ls = await db.select().from(taskOptionLinks).where(inArray(taskOptionLinks.taskId, part));
        if (ls.length) await db.insert(taskOptionLinks).values(ls.map((l) => ({ taskId: idMap.get(l.taskId)!, optionId: l.optionId })));
        const at = await db.select().from(attachments).where(inArray(attachments.taskId, part));
        if (at.length) await db.insert(attachments).values(at.map((a) => ({ taskId: idMap.get(a.taskId)!, url: a.url, name: a.name, size: a.size, uploadedBy: a.uploadedBy })));
      }
    }
    carried = picked.length;
  }

  if (v.switchTo !== false) (await cookies()).set(BOARD_COOKIE, newId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/", "layout");
  return { ok: true, id: newId, carried };
}

/** Admin: lock or unlock a board against edits. */
export async function setBoardReadOnly(boardId: string, readOnly: boolean) {
  await adminOnly();
  await db.update(boards).set({ readOnly }).where(eq(boards.id, z.uuid().parse(boardId)));
  revalidatePath("/", "layout");
  return { ok: true };
}
