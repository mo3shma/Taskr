"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activity, taskDependencies, tasks } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";
import { parseTaskForm, resolveProject, saveRelations, taskValues } from "./save";

export async function createTaskFull(formData: FormData) {
  const user = await requireEditor();
  const { base, ...rel } = parseTaskForm(formData);
  const projectId = await resolveProject(base, user.id);
  const [t] = await db
    .insert(tasks)
    .values({ ...taskValues(base, projectId), createdBy: user.id, position: Date.now() })
    .returning({ id: tasks.id });
  await saveRelations(t.id, rel);
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  revalidatePath("/board");
  redirect(`/tasks/${t.id}`);
}

export async function updateTask(formData: FormData) {
  const user = await requireEditor();
  const id = z.uuid().parse(formData.get("id"));
  const { base, ...rel } = parseTaskForm(formData);
  const projectId = await resolveProject(base, user.id);
  await db.update(tasks).set({ ...taskValues(base, projectId), updatedAt: new Date() }).where(eq(tasks.id, id));
  await saveRelations(id, rel);
  await db.insert(activity).values({ taskId: id, userId: user.id, action: "updated" });
  revalidatePath("/board");
  revalidatePath(`/tasks/${id}`);
}

export async function deleteTask(formData: FormData) {
  await requireEditor();
  const id = z.uuid().parse(formData.get("id"));
  await db.delete(tasks).where(eq(tasks.id, id));
  revalidatePath("/board");
  redirect("/board");
}

export async function addSubtask(formData: FormData) {
  const user = await requireEditor();
  const parentId = z.uuid().parse(formData.get("parentId"));
  const title = z.string().trim().min(1).max(300).parse(formData.get("title"));
  const [parent] = await db.select().from(tasks).where(eq(tasks.id, parentId));
  if (!parent) return;
  const [t] = await db
    .insert(tasks)
    .values({
      title, parentId, section: parent.section, projectId: parent.projectId,
      createdBy: user.id, position: Date.now(),
    })
    .returning({ id: tasks.id });
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  revalidatePath(`/tasks/${parentId}`);
}

export async function addBlocker(formData: FormData) {
  await requireEditor();
  const taskId = z.uuid().parse(formData.get("taskId"));
  const blockedById = z.uuid().parse(formData.get("blockedById"));
  if (taskId === blockedById) return;
  await db.insert(taskDependencies).values({ taskId, blockedById }).onConflictDoNothing();
  revalidatePath(`/tasks/${taskId}`);
}

export async function removeBlocker(formData: FormData) {
  await requireEditor();
  const taskId = z.uuid().parse(formData.get("taskId"));
  const blockedById = z.uuid().parse(formData.get("blockedById"));
  await db.delete(taskDependencies).where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.blockedById, blockedById)));
  revalidatePath(`/tasks/${taskId}`);
}
