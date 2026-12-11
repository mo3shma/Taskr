import "server-only";
import { inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { taskAssignees, taskOptionLinks, taskOptions, tasks } from "@/db/schema";

export type Snap = {
  id: string; title: string; description: string | null; section: string | null; status: string; priority: string; taskType: string;
  dueStart: string | null; dueEnd: string | null; project: string | null; parentId: string | null; createdBy: string | null;
  assignee: string[]; collaborator: string[]; label: string[]; region: string[]; weight: string[]; tag: string[];
  subtaskCount: number; subtaskDone: number; overdue: boolean; daysToDue: number | null; isSubtask: boolean;
};

const DAY = 86400000;
export const today = () => new Date().toISOString().slice(0, 10);

export async function snapshotMany(ids: string[]): Promise<Snap[]> {
  if (!ids.length) return [];
  const rows = await db.select().from(tasks).where(inArray(tasks.id, ids));
  const [people, opts, subs] = await Promise.all([
    db.select().from(taskAssignees).where(inArray(taskAssignees.taskId, ids)),
    db.select({ taskId: taskOptionLinks.taskId, kind: taskOptions.kind, name: taskOptions.name })
      .from(taskOptionLinks).innerJoin(taskOptions, sql`${taskOptions.id} = ${taskOptionLinks.optionId}`)
      .where(inArray(taskOptionLinks.taskId, ids)),
    db.select({ parentId: tasks.parentId, n: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int` })
      .from(tasks).where(inArray(tasks.parentId, ids)).groupBy(tasks.parentId),
  ]);
  const t0 = Date.parse(today());
  return rows.map((r) => {
    const due = r.dueEnd;
    const days = due ? Math.round((Date.parse(due) - t0) / DAY) : null;
    const sub = subs.find((s) => s.parentId === r.id);
    const o = (k: string) => opts.filter((x) => x.taskId === r.id && x.kind === k).map((x) => x.name);
    return {
      id: r.id, title: r.title, description: r.description, section: r.section, status: r.status, priority: r.priority, taskType: r.taskType,
      dueStart: r.dueStart, dueEnd: r.dueEnd, project: r.projectId, parentId: r.parentId, createdBy: r.createdBy,
      assignee: people.filter((p) => p.taskId === r.id && p.role === "assignee").map((p) => p.userId).sort(),
      collaborator: people.filter((p) => p.taskId === r.id && p.role === "collaborator").map((p) => p.userId).sort(),
      label: o("label").sort(), region: o("region").sort(), weight: o("weight").sort(), tag: o("tag").sort(),
      subtaskCount: sub?.n ?? 0, subtaskDone: sub?.done ?? 0,
      overdue: days !== null && days < 0 && r.status !== "done", daysToDue: days, isSubtask: !!r.parentId,
    };
  });
}

export async function snapshotTask(id: string): Promise<Snap | null> {
  return (await snapshotMany([id]))[0] ?? null;
}
