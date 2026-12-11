import { and, asc, desc, eq, gte, ilike, lt, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskAssignees, taskOptionLinks, taskOptions, tasks } from "@/db/schema";

export type TaskFilters = {
  q?: string;
  status?: "open" | "done" | "all";
  section?: string; // section value or "none"
  dept?: string;
  region?: string;
  person?: string;
  project?: string;
  overdueOnly?: boolean;
  boardId?: string;
};

const UUID = /^[0-9a-f-]{36}$/i;

function optionExists(kind: string, name: string): SQL {
  return sql`exists (select 1 from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = ${kind} and o.name = ${name})`;
}

export function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function taskWhere(f: TaskFilters): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (f.boardId) c.push(eq(tasks.boardId, f.boardId));
  const status = f.status ?? "open";
  if (status === "open") c.push(sql`${tasks.status} <> 'done'`);
  if (status === "done") c.push(eq(tasks.status, "done"));
  if (f.q) c.push(ilike(tasks.title, `%${f.q.replace(/[%_\\]/g, "\\$&")}%`));
  if (f.section === "none") c.push(sql`${tasks.section} is null`);
  else if (f.section) c.push(sql`${tasks.section}::text = ${f.section}`);
  if (f.dept) c.push(optionExists("label", f.dept));
  if (f.region) c.push(optionExists("region", f.region));
  if (f.person && f.person.length < 64)
    c.push(sql`exists (select 1 from ${taskAssignees} ta where ta.task_id = ${tasks.id} and ta.user_id = ${f.person})`);
  if (f.project && UUID.test(f.project)) c.push(eq(tasks.projectId, f.project));
  if (f.overdueOnly) c.push(and(sql`${tasks.dueEnd} < ${todayStr()}`, sql`${tasks.status} <> 'done'`));
  return and(...c);
}

export const taskSelect = {
  id: tasks.id,
  title: tasks.title,
  section: tasks.section,
  status: tasks.status,
  priority: tasks.priority,
  dueEnd: tasks.dueEnd,
  createdAt: sql<string>`to_char(${tasks.createdAt}, 'YYYY-MM-DD')`,
  project: projects.name,
  assignees: sql<string | null>`(select string_agg(u.name, ', ' order by u.name) from ${taskAssignees} ta join "user" u on u.id = ta.user_id where ta.task_id = ${tasks.id} and ta.role = 'assignee')`,
  labels: sql<string[]>`coalesce((select array_agg(o.name order by o.name) from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = 'label'), '{}')`,
  regions: sql<string[]>`coalesce((select array_agg(o.name order by o.name) from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = 'region'), '{}')`,
};

export type TaskRowData = {
  id: string; title: string; section: string | null; status: "not_started" | "in_progress" | "done";
  priority: string; dueEnd: string | null; createdAt: string; project: string | null;
  assignees: string | null; labels: string[]; regions: string[];
};

export function isOverdue(r: { dueEnd: string | null; status: string }) {
  return !!r.dueEnd && r.dueEnd < todayStr() && r.status !== "done";
}

export const SORTS = {
  due: [sql`${tasks.dueEnd} asc nulls last`, desc(tasks.createdAt)],
  created: [desc(tasks.createdAt)],
  title: [asc(tasks.title)],
} as const;

export async function listTasks(f: TaskFilters, opts: { sort: keyof typeof SORTS; group?: string; page: number; pageSize: number }) {
  const where = taskWhere(f);
  const groupOrder =
    opts.group === "project" ? [sql`${projects.name} asc nulls last`]
    : opts.group === "section" ? [sql`${tasks.section} asc nulls first`]
    : [];
  const [rows, [{ n }]] = await Promise.all([
    db
      .select(taskSelect)
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(where)
      .orderBy(...groupOrder, ...SORTS[opts.sort])
      .limit(opts.pageSize)
      .offset((opts.page - 1) * opts.pageSize),
    db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(where),
  ]);
  return { rows: rows as TaskRowData[], total: n };
}

export async function tasksInRange(by: "due" | "created", from: string, to: string, f: TaskFilters) {
  const col = by === "due" ? tasks.dueEnd : sql`${tasks.createdAt}::date`;
  return (await db
    .select(taskSelect)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(taskWhere(f), by === "due" ? and(gte(tasks.dueEnd, from), lt(tasks.dueEnd, to)) : and(sql`${col} >= ${from}`, sql`${col} < ${to}`)))
    .orderBy(asc(tasks.dueEnd))
    .limit(1500)) as TaskRowData[];
}

