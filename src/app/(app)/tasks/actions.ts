"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tasks, activity } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";

const schema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(20000).optional(),
  section: z.enum([
    "sprint_backlog", "product_backlog", "tech_issues", "uat",
    "closed_weekly_meeting", "hold", "in_progress", "done",
  ]),
  status: z.enum(["not_started", "in_progress", "done"]),
  priority: z.enum(["low", "medium", "high"]),
  dueEnd: z.string().optional(),
});

export async function updateTask(formData: FormData) {
  const user = await requireEditor();
  const d = schema.parse(Object.fromEntries(formData));
  await db
    .update(tasks)
    .set({
      title: d.title,
      description: d.description || null,
      section: d.section,
      status: d.status,
      priority: d.priority,
      dueEnd: d.dueEnd || null,
      updatedAt: new Date(),
      completedAt: d.status === "done" ? new Date() : null,
    })
    .where(eq(tasks.id, d.id));
  await db.insert(activity).values({ taskId: d.id, userId: user.id, action: "updated" });
  revalidatePath("/board");
  revalidatePath(`/tasks/${d.id}`);
}

export async function deleteTask(formData: FormData) {
  await requireEditor();
  const id = z.uuid().parse(formData.get("id"));
  await db.delete(tasks).where(eq(tasks.id, id));
  revalidatePath("/board");
  redirect("/board");
}
