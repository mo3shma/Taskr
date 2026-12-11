"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tasks, activity } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";

const section = z.enum([
  "sprint_backlog", "product_backlog", "tech_issues", "uat",
  "closed_weekly_meeting", "hold", "in_progress", "done",
]);

export async function createTask(input: { title: string; section: z.infer<typeof section> }) {
  const user = await requireEditor();
  const data = z.object({ title: z.string().trim().min(1).max(300), section }).parse(input);
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
    .from(tasks)
    .where(eq(tasks.section, data.section));
  const [t] = await db
    .insert(tasks)
    .values({ title: data.title, section: data.section, position: Number(max) + 1000, createdBy: user.id })
    .returning({ id: tasks.id });
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  revalidatePath("/board");
  return t.id;
}

export async function moveTask(input: { id: string; section: z.infer<typeof section>; position: number }) {
  const user = await requireEditor();
  const d = z.object({ id: z.uuid(), section, position: z.number().finite() }).parse(input);
  const [before] = await db.select({ section: tasks.section }).from(tasks).where(eq(tasks.id, d.id));
  await db
    .update(tasks)
    .set({
      section: d.section,
      position: d.position,
      updatedAt: new Date(),
      // Moving to "Done" also completes the task.
      ...(d.section === "done" ? { status: "done" as const, completedAt: new Date() } : {}),
    })
    .where(eq(tasks.id, d.id));
  if (before && before.section !== d.section) {
    await db.insert(activity).values({
      taskId: d.id, userId: user.id, action: "moved", diff: { from: before.section, to: d.section },
    });
  }
  revalidatePath("/board");
}
