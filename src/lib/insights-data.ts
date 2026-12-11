import { sql } from "drizzle-orm";
import { db } from "@/db";

const rowsOf = <T,>(res: unknown): T[] => ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];
const q = async <T,>(s: ReturnType<typeof sql>) => rowsOf<T>(await db.execute(s));

export type Insights = Awaited<ReturnType<typeof loadInsights>>;

/** Everything the visual dashboard needs, in a handful of cheap aggregate queries. Top-level tasks only. */
export async function loadInsights(boardId: string) {
  const [kpi, weeks, sections, people, dept, aging, upcoming] = await Promise.all([
    q<{ open: number; done: number; overdue: number; due7: number; created30: number; done30: number; avg_days: number | null }>(sql`
      select count(*) filter (where status <> 'done')::int open,
             count(*) filter (where status = 'done')::int done,
             count(*) filter (where status <> 'done' and due_end < current_date)::int overdue,
             count(*) filter (where status <> 'done' and due_end between current_date and current_date + 7)::int due7,
             count(*) filter (where created_at > now() - interval '30 days')::int created30,
             count(*) filter (where completed_at > now() - interval '30 days')::int done30,
             round(avg(extract(epoch from (completed_at - created_at)) / 86400) filter (where completed_at > now() - interval '30 days'))::float avg_days
      from tasks where parent_id is null and board_id = ${boardId}`),
    q<{ k: string; created: number; completed: number }>(sql`
      select to_char(w, 'DD Mon') k,
        (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and created_at >= w and created_at < w + interval '7 days') created,
        (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and completed_at >= w and completed_at < w + interval '7 days') completed
      from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w order by w`),
    q<{ k: string; open: number; done: number; overdue: number }>(sql`
      select coalesce(section::text, 'none') k, count(*) filter (where status <> 'done')::int open,
             count(*) filter (where status = 'done')::int done,
             count(*) filter (where status <> 'done' and due_end < current_date)::int overdue
      from tasks where parent_id is null and board_id = ${boardId} group by 1`),
    q<{ name: string; open: number; overdue: number; done30: number }>(sql`
      select u.name, count(*) filter (where t.status <> 'done')::int open,
             count(*) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue,
             count(*) filter (where t.status = 'done' and t.completed_at > now() - interval '30 days')::int done30
      from task_assignees a join "user" u on u.id = a.user_id join tasks t on t.id = a.task_id
      where a.role = 'assignee' and t.parent_id is null and t.board_id = ${boardId} group by u.name order by 2 desc limit 12`),
    q<{ k: string; open: number; done30: number }>(sql`
      select o.name k, count(*) filter (where t.status <> 'done')::int open,
             count(*) filter (where t.status = 'done' and t.completed_at > now() - interval '30 days')::int done30
      from tasks t join task_option_links l on l.task_id = t.id join task_options o on o.id = l.option_id
      where o.kind = 'label' and t.parent_id is null and t.board_id = ${boardId} group by 1 order by 2 desc limit 8`),
    q<{ k: string; n: number }>(sql`
      select case when current_date - due_end > 30 then '30+ days' when current_date - due_end > 14 then '15-30 days'
                  when current_date - due_end > 7 then '8-14 days' else '1-7 days' end k, count(*)::int n
      from tasks where parent_id is null and board_id = ${boardId} and status <> 'done' and due_end < current_date group by 1`),
    q<{ title: string; due: string; days: number; who: string | null }>(sql`
      select t.title, t.due_end::text due, (t.due_end - current_date)::int days,
        (select string_agg(u.name, ', ') from task_assignees a join "user" u on u.id = a.user_id where a.task_id = t.id and a.role = 'assignee') who
      from tasks t where t.parent_id is null and t.board_id = ${boardId} and t.status <> 'done' and t.due_end between current_date and current_date + 7 order by t.due_end limit 6`),
  ]);
  return { kpi: kpi[0], weeks, sections, people, dept, aging, upcoming };
}
