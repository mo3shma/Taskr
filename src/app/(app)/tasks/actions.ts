"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activity, attachments, comments, taskAssignees, taskDependencies, tasks } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";
import { currentBoardId } from "@/lib/boards";
import { emitChange, emitSimple } from "@/lib/automations/engine";
import { snapshotTask } from "@/lib/automations/snapshot";
import { parseTaskForm, resolveProject, saveOptions, savePeople, saveRelations, taskValues } from "./save";

export async function createTaskFull(formData: FormData) {
  const user = await requireEditor();
  const { base, ...rel } = parseTaskForm(formData);
  const projectId = await resolveProject(base, user.id);
  const [t] = await db
    .insert(tasks)
    .values({ ...taskValues(base, projectId), boardId: await currentBoardId(), createdBy: user.id, position: Date.now() })
    .returning({ id: tasks.id });
  await saveRelations(t.id, rel);
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  const created = await snapshotTask(t.id);
  if (created) await emitChange(null, created, { actorId: user.id });
  revalidatePath("/board");
  redirect(`/tasks/${t.id}`);
}

export async function updateTask(formData: FormData): Promise<{ changed: boolean }> {
  const user = await requireEditor(formData);
  const id = z.uuid().parse(formData.get("id"));
  const { base, ...rel } = parseTaskForm(formData);
  // Autosave sends only the fields the person actually edited (`_dirty`), so a stale form
  // (or another person's edit, or an automation) is never overwritten by untouched fields.
  const dirty = new Set(formData.getAll("_dirty").map(String));
  const partial = dirty.size > 0;
  const before = await snapshotTask(id);
  if (!partial) {
    const projectId = await resolveProject(base, user.id);
    await db.update(tasks).set({ ...taskValues(base, projectId), updatedAt: new Date() }).where(eq(tasks.id, id));
    await saveRelations(id, rel);
  } else {
    const all = taskValues(base, null);
    const set: Record<string, unknown> = {};
    for (const k of ["title", "description", "section", "status", "priority", "taskType", "dueStart", "dueEnd", "triage"] as const) {
      if (dirty.has(k)) set[k] = all[k];
    }
    if (dirty.has("status")) set.completedAt = base.status === "done" ? new Date() : null;
    if (dirty.has("projectId") || dirty.has("newProject")) set.projectId = await resolveProject(base, user.id);
    await db.update(tasks).set({ ...set, updatedAt: new Date() }).where(eq(tasks.id, id));
    if (dirty.has("assignees") || dirty.has("collaborators")) await savePeople(id, rel);
    if (dirty.has("options")) await saveOptions(id, rel.options);
  }
  await db.insert(activity).values({ taskId: id, userId: user.id, action: "updated" });
  const after = await snapshotTask(id);
  let changed = false;
  if (before && after) {
    await emitChange(before, after, { actorId: user.id });
    // Did an automation rewrite the task after we saved it? Then the open form must reload its values.
    const final = await snapshotTask(id);
    changed = !!final && JSON.stringify({ ...final }) !== JSON.stringify({ ...after });
  }
  revalidatePath("/board");
  revalidatePath(`/tasks/${id}`);
  return { changed };
}

export async function deleteTask(formData: FormData) {
  await requireEditor(formData);
  const id = z.uuid().parse(formData.get("id"));
  await db.delete(tasks).where(eq(tasks.id, id));
  revalidatePath("/board");
  redirect("/board");
}

export async function addSubtask(formData: FormData) {
  const user = await requireEditor(formData);
  const parentId = z.uuid().parse(formData.get("parentId"));
  const title = z.string().trim().min(1).max(300).parse(formData.get("title"));
  const assignee = z.string().min(1).max(100).optional().catch(undefined).parse(formData.get("assignee") || undefined);
  const due = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined).parse(formData.get("due") || undefined);
  const [parent] = await db.select().from(tasks).where(eq(tasks.id, parentId));
  if (!parent) return;
  const [t] = await db
    .insert(tasks)
    .values({
      title, parentId, boardId: parent.boardId, section: parent.section, projectId: parent.projectId,
      dueEnd: due ?? null, createdBy: user.id, position: Date.now(),
    })
    .returning({ id: tasks.id });
  if (assignee) await db.insert(taskAssignees).values({ taskId: t.id, userId: assignee, role: "assignee" }).onConflictDoNothing();
  await db.insert(activity).values({ taskId: t.id, userId: user.id, action: "created" });
  await db.insert(activity).values({ taskId: parentId, userId: user.id, action: `added sub-task "${title.slice(0, 80)}"` });
  const createdSub = await snapshotTask(t.id);
  if (createdSub) await emitChange(null, createdSub, { actorId: user.id });
  revalidatePath(`/tasks/${parentId}`);
}

export async function toggleSubtask(formData: FormData) {
  const user = await requireEditor(formData);
  const id = z.uuid().parse(formData.get("id"));
  const parentId = z.uuid().parse(formData.get("parentId"));
  const [t] = await db.select({ status: tasks.status }).from(tasks).where(and(eq(tasks.id, id), eq(tasks.parentId, parentId)));
  if (!t) return;
  const done = t.status === "done";
  const before = await snapshotTask(id);
  await db.update(tasks).set({ status: done ? "not_started" : "done", completedAt: done ? null : new Date(), updatedAt: new Date() }).where(eq(tasks.id, id));
  await db.insert(activity).values({ taskId: id, userId: user.id, action: done ? "reopened" : "marked done" });
  const after = await snapshotTask(id);
  if (before && after) await emitChange(before, after, { actorId: user.id });
  revalidatePath(`/tasks/${parentId}`);
}

export async function addComment(formData: FormData) {
  const user = await requireEditor(formData);
  const taskId = z.uuid().parse(formData.get("taskId"));
  const body = z.string().trim().min(1).max(20000).parse(formData.get("body"));
  await db.insert(comments).values({ taskId, userId: user.id, body });
  await db.insert(activity).values({ taskId, userId: user.id, action: "commented" });
  await emitSimple("comment_added", taskId, user.id);
  revalidatePath(`/tasks/${taskId}`);
}

export async function deleteComment(formData: FormData) {
  const user = await requireEditor(formData);
  const id = z.uuid().parse(formData.get("id"));
  const [c] = await db.select().from(comments).where(eq(comments.id, id));
  if (!c) return;
  if (c.userId !== user.id && (user as { role?: string }).role !== "admin") return;
  await db.delete(comments).where(eq(comments.id, id));
  revalidatePath(`/tasks/${c.taskId}`);
}

export async function addBlocker(formData: FormData) {
  await requireEditor(formData);
  const taskId = z.uuid().parse(formData.get("taskId"));
  const blockedById = z.uuid().parse(formData.get("blockedById"));
  if (taskId === blockedById) return;
  await db.insert(taskDependencies).values({ taskId, blockedById }).onConflictDoNothing();
  revalidatePath(`/tasks/${taskId}`);
}

export async function removeBlocker(formData: FormData) {
  await requireEditor(formData);
  const taskId = z.uuid().parse(formData.get("taskId"));
  const blockedById = z.uuid().parse(formData.get("blockedById"));
  await db.delete(taskDependencies).where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.blockedById, blockedById)));
  revalidatePath(`/tasks/${taskId}`);
}

export async function addLink(formData: FormData) {
  const user = await requireEditor(formData);
  const taskId = z.uuid().parse(formData.get("taskId"));
  let raw = String(formData.get("url") ?? "").trim();
  if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  const parsed = z.url({ protocol: /^https?$/ }).max(2000).safeParse(raw);
  if (!parsed.success) return;
  const host = new URL(parsed.data).hostname.replace(/^www\./, "");
  const name = z.string().trim().max(200).catch("").parse(formData.get("name")) || host;
  await db.insert(attachments).values({ taskId, url: parsed.data, name, uploadedBy: user.id });
  await db.insert(activity).values({ taskId, userId: user.id, action: `attached link "${name.slice(0, 80)}"` });
  revalidatePath(`/tasks/${taskId}`);
}

export async function deleteLink(formData: FormData) {
  const user = await requireEditor(formData);
  const id = z.uuid().parse(formData.get("id"));
  const [a] = await db.select().from(attachments).where(eq(attachments.id, id));
  if (!a) return;
  await db.delete(attachments).where(eq(attachments.id, id));
  await db.insert(activity).values({ taskId: a.taskId, userId: user.id, action: `removed link "${a.name.slice(0, 80)}"` });
  revalidatePath(`/tasks/${a.taskId}`);
}
