"use server";

import { currentBoardId } from "@/lib/boards";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tasks, activity, appSettings } from "@/db/schema";
import { emitChange } from "@/lib/automations/engine";
import { snapshotTask } from "@/lib/automations/snapshot";
import { requireEditor } from "@/lib/permissions";

const section = z.enum([
  "sprint_backlog", "product_backlog", "tech_issues", "uat",
  "closed_weekly_meeting", "hold", "in_progress", "done",
]);

export async function createTask(input: { title: string; section: z.infer<typeof section> | "none" }) {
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

export async function moveTask(input: { id: string; section: z.infer<typeof section> | "none"; position: number }) {
  const user = await requireEditor();
  const d = z.object({ id: z.uuid(), section: section.or(z.literal("none")), position: z.number().finite() }).parse(input);
  const target = d.section === "none" ? null : d.section;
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
  const valid = z.array(z.string().max(40)).max(20).parse(order).filter((v) => v === "none" || section.safeParse(v).success);
  await db.insert(appSettings).values({ key: "board_order", value: JSON.stringify(valid) }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(valid) } });
  revalidatePath("/board");
}

/** Quick status change from a board card. Runs automations (e.g. Done -> UAT) and returns the final state. */
export async function setTaskStatus(input: { id: string; status: "not_started" | "in_progress" | "done" }): Promise<{ section: string | null; status: string }> {
  const user = await requireEditor();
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
