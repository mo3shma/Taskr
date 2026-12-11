"use server";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { requireUser } from "@/lib/session";

const rowsOf = <T,>(res: unknown): T[] => ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];

export type SearchFilters = {
  q: string; boardId?: string; section?: string; assignee?: string; status?: "open" | "done" | "not_started" | "in_progress";
  label?: string; region?: string; project?: string; from?: string; to?: string; subtasks?: "all" | "only" | "top";
};
export type SearchHit = {
  id: string; title: string; parent: string | null; board: string; section: string | null; sectionName: string | null; status: string;
  due: string | null; who: string | null; match: "title" | "text" | "comment";
};

const schema = z.object({
  q: z.string().max(200), boardId: z.uuid().optional(), section: z.string().max(60).optional(), assignee: z.string().max(80).optional(),
  status: z.enum(["open", "done", "not_started", "in_progress"]).optional(), label: z.string().max(120).optional(), region: z.string().max(120).optional(),
  project: z.uuid().optional(), from: z.iso.date().optional(), to: z.iso.date().optional(), subtasks: z.enum(["all", "only", "top"]).optional(),
});

/** Search tasks and sub-tasks by title, text and comments, with optional filters. Case-insensitive substring match. */
export async function searchTasks(input: unknown): Promise<SearchHit[]> {
  await requireUser();
  const f = schema.parse(input);
  const q = f.q.trim();
  const hasFilter = !!(f.boardId || f.section || f.assignee || f.status || f.label || f.region || f.project || f.from || f.to);
  if (q.length < 2 && !hasFilter) return [];
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const conds: SQL[] = [];
  if (q.length >= 2) conds.push(sql`(t.title ilike ${like} or t.description ilike ${like} or exists (select 1 from comments c where c.task_id = t.id and c.body ilike ${like}))`);
  if (f.boardId) conds.push(sql`t.board_id = ${f.boardId}`);
  if (f.section) conds.push(f.section === "none" ? sql`t.section is null` : sql`t.section = ${f.section}`);
  if (f.assignee) conds.push(sql`exists (select 1 from task_assignees a where a.task_id = t.id and a.user_id = ${f.assignee})`);
  if (f.status === "open") conds.push(sql`t.status <> 'done'`);
  else if (f.status) conds.push(sql`t.status = ${f.status}`);
  if (f.label) conds.push(sql`exists (select 1 from task_option_links l where l.task_id = t.id and l.option_id = ${f.label})`);
  if (f.region) conds.push(sql`exists (select 1 from task_option_links l where l.task_id = t.id and l.option_id = ${f.region})`);
  if (f.project) conds.push(sql`t.project_id = ${f.project}`);
  if (f.from) conds.push(sql`t.due_end >= ${f.from}::date`);
  if (f.to) conds.push(sql`t.due_end <= ${f.to}::date`);
  if (f.subtasks === "only") conds.push(sql`t.parent_id is not null`);
  if (f.subtasks === "top") conds.push(sql`t.parent_id is null`);
  const where = conds.length ? sql.join(conds, sql` and `) : sql`true`;
  const rows = rowsOf<Omit<SearchHit, "match"> & { in_title: boolean; in_text: boolean }>(await db.execute(sql`
    select t.id, t.title, p.title as parent, b.name as board, t.section, bs.name as "sectionName", t.status::text status, t.due_end::text due,
      (select string_agg(u.name, ', ') from task_assignees a join "user" u on u.id = a.user_id where a.task_id = t.id and a.role = 'assignee') who,
      ${q.length >= 2 ? sql`t.title ilike ${like}` : sql`true`} as in_title,
      ${q.length >= 2 ? sql`t.description ilike ${like}` : sql`false`} as in_text
    from tasks t
    join boards b on b.id = t.board_id
    left join tasks p on p.id = t.parent_id
    left join board_sections bs on bs.board_id = t.board_id and bs.key = t.section
    where ${where}
    order by (case when ${q.length >= 2 ? sql`t.title ilike ${like}` : sql`true`} then 0 else 1 end), t.updated_at desc
    limit 40`));
  return rows.map((r) => ({ id: r.id, title: r.title, parent: r.parent, board: r.board, section: r.section, sectionName: r.sectionName, status: r.status, due: r.due, who: r.who, match: r.in_title ? "title" : r.in_text ? "text" : "comment" }));
}

export type SearchOptions = {
  boards: { id: string; name: string }[]; sections: { key: string; name: string }[]; people: { id: string; name: string }[];
  labels: { id: string; name: string }[]; regions: { id: string; name: string }[]; projects: { id: string; name: string; board: string }[];
};

export async function searchOptions(): Promise<SearchOptions> {
  await requireUser();
  const [boards, sections, people, opts, projects] = await Promise.all([
    db.execute(sql`select id, name from boards order by year desc, created_at desc`),
    db.execute(sql`select key, min(name) as name from board_sections group by key order by min(position)`),
    db.execute(sql`select id, name from "user" where id not like 'ph\\_%' order by name`),
    db.execute(sql`select id, name, kind from task_options where kind in ('label','region') order by name`),
    db.execute(sql`select p.id, p.name, b.name as board from projects p left join boards b on b.id = p.board_id order by b.year desc, p.name`),
  ]);
  const o = rowsOf<{ id: string; name: string; kind: string }>(opts);
  return {
    boards: rowsOf(boards), sections: rowsOf(sections), people: rowsOf(people),
    labels: o.filter((x) => x.kind === "label"), regions: o.filter((x) => x.kind === "region"), projects: rowsOf(projects),
  };
}
