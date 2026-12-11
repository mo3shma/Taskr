import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

const rowsOf = <T,>(res: unknown): T[] => ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];
const q = async <T,>(s: SQL) => rowsOf<T>(await db.execute(s));

export type StatsFilter = { days: number; sections: string[] };
export type DrillKind = "section" | "label" | "region" | "person" | "aging" | "period" | "status";
export type DrillReq = StatsFilter & { kind: DrillKind; key: string; series?: "created" | "completed" };
export type DrillTask = { id: string; title: string; section: string | null; status: string; due: string | null; who: string | null };

/** Section filter on tasks aliased `t`. Empty list means all sections. */
const secCond = (sections: string[]) =>
  sections.length ? sql`and coalesce(t.section, 'none') in (${sql.join(sections.map((s) => sql`${s}`), sql`, `)})` : sql``;

/** Weekly buckets up to 180 days, monthly beyond that. */
const bucket = (days: number) => (days > 180 ? "month" : "week");

export async function loadStats(boardId: string, f: StatsFilter) {
  const sc = secCond(f.sections);
  const unit = bucket(f.days);
  const label = unit === "month" ? sql`'Mon YY'` : sql`'DD Mon'`;
  const stepInterval = unit === "month" ? sql`interval '1 month'` : sql`interval '1 week'`;
  const n = unit === "month" ? Math.min(24, Math.ceil(f.days / 30)) : Math.max(2, Math.ceil(f.days / 7));
  const from = unit === "month" ? sql`date_trunc('month', now()) - (${n - 1} * interval '1 month')` : sql`date_trunc('week', now()) - (${n - 1} * interval '1 week')`;
  const trunc = unit === "month" ? sql`'month'` : sql`'week'`;

  const [kpi, series, sections, labels, regions, people, aging] = await Promise.all([
    q<{ total: number; open: number; done: number; overdue: number; created: number; done_range: number; avg_days: number | null }>(sql`
      select count(*)::int total,
             count(*) filter (where t.status <> 'done')::int open,
             count(*) filter (where t.status = 'done')::int done,
             count(*) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue,
             count(*) filter (where t.created_at > now() - make_interval(days => ${f.days}))::int created,
             count(*) filter (where t.completed_at > now() - make_interval(days => ${f.days}))::int done_range,
             round(avg(extract(epoch from (t.completed_at - t.created_at)) / 86400) filter (where t.completed_at > now() - make_interval(days => ${f.days})))::float avg_days
      from tasks t where t.parent_id is null and t.board_id = ${boardId} ${sc}`),
    q<{ k: string; start: string; created: number; completed: number }>(sql`
      select to_char(w, ${label}) k, to_char(w, 'YYYY-MM-DD') start,
        (select count(*)::int from tasks t where t.parent_id is null and t.board_id = ${boardId} ${sc} and t.created_at >= w and t.created_at < w + ${stepInterval}) created,
        (select count(*)::int from tasks t where t.parent_id is null and t.board_id = ${boardId} ${sc} and t.completed_at >= w and t.completed_at < w + ${stepInterval}) completed
      from generate_series(${from}, date_trunc(${trunc}, now()), ${stepInterval}) w order by w`),
    q<{ k: string; open: number; done: number }>(sql`
      select coalesce(t.section, 'none') k, count(*) filter (where t.status <> 'done')::int open, count(*) filter (where t.status = 'done')::int done
      from tasks t where t.parent_id is null and t.board_id = ${boardId} ${sc} group by 1`),
    q<{ k: string; open: number; done: number }>(sql`
      select o.name k, count(*) filter (where t.status <> 'done')::int open, count(*) filter (where t.status = 'done')::int done
      from tasks t join task_option_links l on l.task_id = t.id join task_options o on o.id = l.option_id
      where o.kind = 'label' and t.parent_id is null and t.board_id = ${boardId} ${sc} group by 1 order by 2 desc limit 12`),
    q<{ k: string; open: number; done: number }>(sql`
      select o.name k, count(*) filter (where t.status <> 'done')::int open, count(*) filter (where t.status = 'done')::int done
      from tasks t join task_option_links l on l.task_id = t.id join task_options o on o.id = l.option_id
      where o.kind = 'region' and t.parent_id is null and t.board_id = ${boardId} ${sc} group by 1 order by 2 desc limit 12`),
    q<{ k: string; open: number; overdue: number; done_range: number }>(sql`
      select u.name k, count(*) filter (where t.status <> 'done')::int open,
             count(*) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue,
             count(*) filter (where t.status = 'done' and t.completed_at > now() - make_interval(days => ${f.days}))::int done_range
      from task_assignees a join "user" u on u.id = a.user_id join tasks t on t.id = a.task_id
      where a.role = 'assignee' and t.parent_id is null and t.board_id = ${boardId} ${sc} group by u.name order by 2 desc limit 15`),
    q<{ k: string; n: number }>(sql`
      select case when current_date - t.due_end > 30 then '30+ days' when current_date - t.due_end > 14 then '15-30 days'
                  when current_date - t.due_end > 7 then '8-14 days' else '1-7 days' end k, count(*)::int n
      from tasks t where t.parent_id is null and t.board_id = ${boardId} and t.status <> 'done' and t.due_end < current_date ${sc} group by 1`),
  ]);
  return { unit, kpi: kpi[0], series, sections, labels, regions, people, aging, filter: f };
}

/** The tasks behind a chart slice, for click-to-drill. */
export async function loadDrill(boardId: string, r: DrillReq): Promise<DrillTask[]> {
  const sc = secCond(r.sections);
  let cond: SQL;
  switch (r.kind) {
    case "section": cond = sql`and coalesce(t.section, 'none') = ${r.key} and t.status <> 'done'`; break;
    case "status": cond = r.key === "done" ? sql`and t.status = 'done'` : r.key === "overdue" ? sql`and t.status <> 'done' and t.due_end < current_date` : sql`and t.status <> 'done'`; break;
    case "label": case "region": cond = sql`and exists (select 1 from task_option_links l join task_options o on o.id = l.option_id where l.task_id = t.id and o.kind = ${r.kind} and o.name = ${r.key}) and t.status <> 'done'`; break;
    case "person": cond = sql`and exists (select 1 from task_assignees a join "user" u on u.id = a.user_id where a.task_id = t.id and a.role = 'assignee' and u.name = ${r.key}) and t.status <> 'done'`; break;
    case "aging": {
      const [lo, hi] = ({ "1-7 days": [1, 7], "8-14 days": [8, 14], "15-30 days": [15, 30], "30+ days": [31, 100000] } as Record<string, [number, number]>)[r.key] ?? [1, 100000];
      cond = sql`and t.status <> 'done' and current_date - t.due_end between ${lo} and ${hi}`; break;
    }
    case "period": {
      const unit = bucket(r.days) === "month" ? sql`interval '1 month'` : sql`interval '1 week'`;
      const col = r.series === "completed" ? sql`t.completed_at` : sql`t.created_at`;
      cond = sql`and ${col} >= ${r.key}::date and ${col} < ${r.key}::date + ${unit}`; break;
    }
  }
  return q<DrillTask>(sql`
    select t.id, t.title, t.section, t.status::text status, t.due_end::text due,
      (select string_agg(u.name, ', ') from task_assignees a join "user" u on u.id = a.user_id where a.task_id = t.id and a.role = 'assignee') who
    from tasks t where t.parent_id is null and t.board_id = ${boardId} ${sc} ${cond}
    order by t.due_end nulls last, t.created_at desc limit 40`);
}
