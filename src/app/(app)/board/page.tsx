import { getSections } from "@/lib/sections";
import { withNone } from "@/lib/tasks";
import { currentBoard } from "@/lib/boards";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, projects, taskAssignees, taskOptionLinks, taskOptions, tasks, user } from "@/db/schema";
import { requireUser } from "@/lib/session";
import type { BoardTask } from "@/lib/tasks";
import { Board } from "@/components/board";

export default async function BoardPage() {
  const me = await requireUser();
  const board = await currentBoard();
  const boardId = board.id;
  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      section: tasks.section,
      status: tasks.status,
      priority: tasks.priority,
      dueEnd: tasks.dueEnd,
      createdAt: sql<string>`to_char(${tasks.createdAt}, 'YYYY-MM-DD')`,
      createdTs: sql<number>`(extract(epoch from ${tasks.createdAt}) * 1000)::float8`,
      position: tasks.position,
      assignee: sql<string | null>`(select u.name from ${taskAssignees} ta join ${user} u on u.id = ta.user_id where ta.task_id = ${tasks.id} and ta.role = 'assignee' limit 1)`,
      project: projects.name,
      people: sql<string[]>`coalesce((select array_agg(ta.user_id) from ${taskAssignees} ta where ta.task_id = ${tasks.id}), '{}')`,
      labelNames: sql<string[]>`coalesce((select array_agg(o.name) from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = 'label'), '{}')`,
      labels: sql<string | null>`(select string_agg(o.name, ', ' order by o.name) from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = 'label')`,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(sql`${tasks.parentId} is null`, eq(tasks.boardId, boardId)))
    .orderBy(asc(tasks.position))
    .limit(5000);

  const today = new Date().toISOString().slice(0, 10);
  const data: BoardTask[] = rows.map((r) => {
    const overdue = !!r.dueEnd && r.dueEnd < today && r.status !== "done";
    const overdueDays = overdue ? Math.max(1, Math.round((Date.parse(today) - Date.parse(r.dueEnd!)) / 86400000)) : 0;
    return { ...r, section: r.section ?? ("none" as const), overdue, overdueDays };
  });

  const [people, labelOptions, [orderRow], sections] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select({ name: taskOptions.name }).from(taskOptions).where(eq(taskOptions.kind, "label")).orderBy(asc(taskOptions.name)),
    db.select().from(appSettings).where(eq(appSettings.key, `board_order:${boardId}`)),
    getSections(boardId),
  ]);
  let columnOrder: string[] = [];
  try { columnOrder = orderRow ? (JSON.parse(orderRow.value) as string[]) : []; } catch { /* default order */ }

  return (
    <Board
      initial={data}
      canEdit={(me as { role?: string }).role !== "viewer"}
      meId={me.id}
      people={people}
      labels={labelOptions.map((l) => l.name)}
      columnOrder={columnOrder}
      columns={withNone(sections)}
      readOnly={board.readOnly}
    />
  );
}
