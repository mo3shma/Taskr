import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { roadmapItems, roadmapItemTasks, roadmapNotes, tasks } from "@/db/schema";

export type RoadmapItem = typeof roadmapItems.$inferSelect & { total: number; done: number; taskIds: string[] };

/** Items for a year (optionally one project) with progress rolled up from linked tasks. */
export async function loadRoadmap(year: number, projectId: string | null, boardId: string): Promise<RoadmapItem[]> {
  const items = await db
    .select()
    .from(roadmapItems)
    .where(and(eq(roadmapItems.boardId, boardId), eq(roadmapItems.year, year), projectId ? eq(roadmapItems.projectId, projectId) : sql`true`))
    .orderBy(roadmapItems.period, roadmapItems.createdAt);
  if (!items.length) return [];
  const links = await db
    .select({ itemId: roadmapItemTasks.itemId, taskId: roadmapItemTasks.taskId, status: tasks.status })
    .from(roadmapItemTasks)
    .innerJoin(tasks, eq(tasks.id, roadmapItemTasks.taskId))
    .where(inArray(roadmapItemTasks.itemId, items.map((i) => i.id)));
  return items.map((i) => {
    const l = links.filter((x) => x.itemId === i.id);
    return { ...i, total: l.length, done: l.filter((x) => x.status === "done").length, taskIds: l.map((x) => x.taskId) };
  });
}

export const QUARTER_MONTHS: Record<number, number[]> = { 1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12] };
export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export async function recentNotes(year: number, projectId: string | null, boardId: string) {
  return db.select().from(roadmapNotes)
    .where(and(eq(roadmapNotes.boardId, boardId), eq(roadmapNotes.year, year), projectId ? eq(roadmapNotes.projectId, projectId) : sql`true`))
    .orderBy(desc(roadmapNotes.createdAt)).limit(4);
}
