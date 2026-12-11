"use server";

import { currentBoardId } from "@/lib/boards";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tasks, activity, appSettings, boardSections } from "@/db/schema";
import { nextColor, sectionKeysForTask, slugify } from "@/lib/sections";
import { emitChange } from "@/lib/automations/engine";
import { snapshotTask } from "@/lib/automations/snapshot";
import { requireEditor } from "@/lib/permissions";

const section = z.string().min(1).max(60).regex(/^[a-z0-9_]+$/);

export async function createTask(input: { title: string; section: string }) {
  const user = await requireEditor();
  const data = z.object({ title: z.string().trim().min(1).max(300), section: section.or(z.literal("none")) }).parse(input);
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
    .from(tasks)
    .where(and(eq(tasks.boardId, await currentBoardId()), data.section === "none" ? isNull(tasks.section) : eq(tasks.section, data.section)));
  const [t] = await db
    .insert(tasks)
    .values({ title: data.title, boardId: await currentBoardId(), section: data.section === "none" ? null : data.section, position: Number(max) + 1000, createdBy: user.id })
    .returning({ id: tasks.id });
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  const created = await snapshotTask(t.id);
  if (created) await emitChange(null, created, { actorId: user.id });
  revalidatePath("/board");
  return t.id;
}

export async function moveTask(input: { id: string; section: string; position: number }) {
  const user = await requireEditor(input.id);
  const d = z.object({ id: z.uuid(), section: section.or(z.literal("none")), position: z.number().finite() }).parse(input);
  const target = d.section === "none" ? null : d.section;
  if (target && !(await sectionKeysForTask(d.id)).includes(target)) throw new Error("Unknown section for this board");
  const [before] = await db.select({ section: tasks.section }).from(tasks).where(eq(tasks.id, d.id));
  const snapBefore = await snapshotTask(d.id);
  await db
    .update(tasks)
    .set({
      section: target,
      position: d.position,
      updatedAt: new Date(),
      // Moving to "Done" also completes the task.
      ...(target === "done" ? { status: "done" as const, completedAt: new Date() } : {}),
    })
    .where(eq(tasks.id, d.id));
  if (before && before.section !== target) {
    await db.insert(activity).values({
      taskId: d.id, userId: user.id, action: "moved", diff: { from: before.section, to: target },
    });
  }
  if (snapBefore && before && before.section !== target) {
    const snapAfter = await snapshotTask(d.id);
    if (snapAfter) await emitChange(snapBefore, snapAfter, { actorId: user.id });
  }
  revalidatePath("/board");
}

/** Shared column order for the whole team. */
export async function saveColumnOrder(order: string[]) {
  await requireEditor();
  const valid = z.array(z.string().max(60)).max(60).parse(order).filter((v) => v === "none" || section.safeParse(v).success);
  const key = `board_order:${await currentBoardId()}`;
  await db.insert(appSettings).values({ key, value: JSON.stringify(valid) }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(valid) } });
  revalidatePath("/board");
}

/** Quick status change from a board card. Runs automations (e.g. Done -> UAT) and returns the final state. */
export async function setTaskStatus(input: { id: string; status: "not_started" | "in_progress" | "done" }): Promise<{ section: string | null; status: string }> {
  const user = await requireEditor(input.id);
  const d = z.object({ id: z.uuid(), status: z.enum(["not_started", "in_progress", "done"]) }).parse(input);
  const before = await snapshotTask(d.id);
  if (!before) throw new Error("Task not found");
  await db.update(tasks).set({ status: d.status, completedAt: d.status === "done" ? new Date() : null, updatedAt: new Date() }).where(eq(tasks.id, d.id));
  await db.insert(activity).values({ taskId: d.id, userId: user.id, action: d.status === "done" ? "marked done" : d.status === "in_progress" ? "marked in progress" : "reopened" });
  const after = await snapshotTask(d.id);
  if (after) await emitChange(before, after, { actorId: user.id });
  const final = await snapshotTask(d.id);
  revalidatePath("/board");
  return { section: final?.section ?? null, status: final?.status ?? d.status };
}

/** Add a new section (column) to the current board. Anyone who can edit may add one. */
export async function addSection(name: string): Promise<{ ok: boolean; key?: string; name?: string; color?: string; error?: string }> {
  await requireEditor();
  const n = z.string().trim().min(1).max(60).safeParse(name);
  if (!n.success) return { ok: false, error: "Type a section name (up to 60 characters)." };
  const boardId = await currentBoardId();
  const existing = await db.select().from(boardSections).where(eq(boardSections.boardId, boardId));
  const dup = existing.find((s) => s.name.trim().toLowerCase() === n.data.toLowerCase());
  if (dup) return { ok: true, key: dup.key, name: dup.name, color: dup.color };
  let key = slugify(n.data);
  if (existing.some((s) => s.key === key)) key = `${key}_${existing.length + 1}`;
  const color = nextColor(existing.length);
  await db.insert(boardSections).values({ boardId, key, name: n.data, color, position: existing.length });
  revalidatePath("/", "layout");
  return { ok: true, key, name: n.data, color };
}

/** Rename a section and/or change its colour. The key stays the same so tasks and automations keep working. */
export async function updateSection(key: string, patch: { name?: string; color?: string }): Promise<{ ok: boolean; error?: string }> {
  await requireEditor();
  const p = z.object({ name: z.string().trim().min(1).max(60).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).safeParse(patch);
  if (!p.success) return { ok: false, error: "Use a name up to 60 characters and a valid colour." };
  const boardId = await currentBoardId();
  const set: { name?: string; color?: string } = {};
  if (p.data.name) set.name = p.data.name;
  if (p.data.color) set.color = p.data.color;
  if (!Object.keys(set).length) return { ok: true };
  await db.update(boardSections).set(set).where(and(eq(boardSections.boardId, boardId), eq(boardSections.key, key)));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Delete a section; its tasks move to `moveTo` (another section key) or to "No section" when null. */
export async function deleteSection(key: string, moveTo: string | null): Promise<{ ok: boolean; moved?: number; error?: string }> {
  await requireEditor();
  const boardId = await currentBoardId();
  const all = await db.select().from(boardSections).where(eq(boardSections.boardId, boardId));
  if (!all.some((s) => s.key === key)) return { ok: false, error: "Section not found." };
  if (moveTo && (moveTo === key || !all.some((s) => s.key === moveTo))) return { ok: false, error: "Pick a different section to move the tasks to." };
  const moved = await db.update(tasks).set({ section: moveTo }).where(and(eq(tasks.boardId, boardId), eq(tasks.section, key))).returning({ id: tasks.id });
  await db.delete(boardSections).where(and(eq(boardSections.boardId, boardId), eq(boardSections.key, key)));
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, `board_order:${boardId}`));
  if (row) {
    try {
      const order = JSON.parse(String(row.value)) as string[];
      await db.update(appSettings).set({ value: JSON.stringify(order.filter((k) => k !== key)) }).where(eq(appSettings.key, `board_order:${boardId}`));
    } catch {}
  }
  revalidatePath("/", "layout");
  return { ok: true, moved: moved.length };
}
