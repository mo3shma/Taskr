import { currentBoardId } from "@/lib/boards";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";

const rowsOf = <T,>(res: unknown): T[] => ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];

function Bars({ title, data, color = "var(--blue)" }: { title: string; data: { label: string; value: number; color?: string }[]; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <section className="brut-card p-4">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <ul className="grid gap-2">
        {data.length === 0 && <li className="font-mono text-sm text-muted">No data.</li>}
        {data.map((d) => (
          <li key={d.label} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2 text-sm">
            <span className="truncate font-bold" title={d.label}>{d.label}</span>
            <span className="h-5 border-2 border-ink bg-card">
              <span className="block h-full" style={{ width: `${(d.value / max) * 100}%`, background: d.color ?? color }} />
            </span>
            <span className="text-right font-mono">{d.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function StatsPage() {
  await requireUser();
  const boardId = await currentBoardId();
  const columns = withNone(await getSections(boardId));
  const [totals, bySection, byLabel, byRegion, load, weekly] = await Promise.all([
    db.execute(sql`select count(*)::int total, count(*) filter (where status <> 'done')::int open, count(*) filter (where status = 'done')::int done, count(*) filter (where status <> 'done' and due_end < current_date)::int overdue from tasks where parent_id is null and board_id = ${boardId}`),
    db.execute(sql`select coalesce(section::text, 'none') k, count(*) filter (where status <> 'done')::int open, count(*) filter (where status = 'done')::int done from tasks where parent_id is null and board_id = ${boardId} group by 1`),
    db.execute(sql`select o.name k, count(*)::int n from tasks t join task_option_links l on l.task_id = t.id join task_options o on o.id = l.option_id where o.kind = 'label' and t.parent_id is null and t.board_id = ${boardId} and t.status <> 'done' group by 1 order by 2 desc`),
    db.execute(sql`select o.name k, count(*)::int n from tasks t join task_option_links l on l.task_id = t.id join task_options o on o.id = l.option_id where o.kind = 'region' and t.parent_id is null and t.board_id = ${boardId} and t.status <> 'done' group by 1 order by 2 desc limit 10`),
    db.execute(sql`select u.name k, count(*) filter (where t.status <> 'done')::int open, count(*) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue from task_assignees a join "user" u on u.id = a.user_id join tasks t on t.id = a.task_id where a.role = 'assignee' and t.parent_id is null and t.board_id = ${boardId} group by 1 order by 2 desc limit 20`),
    db.execute(sql`select to_char(w, 'MM-DD') k, (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and created_at >= w and created_at < w + interval '7 days') created, (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and completed_at >= w and completed_at < w + interval '7 days') completed from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w order by w`),
  ]);

  const t = rowsOf<{ total: number; open: number; done: number; overdue: number }>(totals)[0];
  const sections = rowsOf<{ k: string; open: number; done: number }>(bySection);
  const wk = rowsOf<{ k: string; created: number; completed: number }>(weekly);
  const wmax = Math.max(1, ...wk.flatMap((w) => [w.created, w.completed]));

  return (
    <div className="grid max-w-5xl gap-4">
      <h1 className="text-2xl font-bold">Stats</h1>
      <p className="-mt-2 text-xs text-muted">Top-level tasks only (sub-tasks are not counted), same as AI insights.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["Total", t.total, "var(--card)"], ["Open", t.open, "var(--blue)"], ["Done", t.done, "var(--green)"], ["Overdue", t.overdue, t.overdue ? "#ff5c5c" : "var(--card)"]] as const).map(([l, n, c]) => (
          <div key={l} className="brut-card p-3 text-[#111]" style={{ background: c }}>
            <div className="text-2xl font-bold">{n}</div>
            <div className="font-mono text-xs">{l}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Bars
          title="Tasks by section (open + done)"
          data={columns.map((c) => { const r = sections.find((s) => s.k === c.value); return { label: `${c.label}${r?.done ? ` (${r.done} done)` : ""}`, value: (r?.open ?? 0) + (r?.done ?? 0), color: c.color }; })}
        />
        <Bars title="Open tasks by department" data={rowsOf<{ k: string; n: number }>(byLabel).map((r) => ({ label: r.k, value: r.n }))} color="var(--pink)" />
        <Bars title="Open tasks by region (top 10)" data={rowsOf<{ k: string; n: number }>(byRegion).map((r) => ({ label: r.k, value: r.n }))} color="var(--orange)" />
        <Bars title="Open workload per person" data={rowsOf<{ k: string; open: number }>(load).map((r) => ({ label: r.k, value: r.open }))} color="var(--green)" />
      </div>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-lg font-bold">Created vs completed per week</h2>
        <div className="flex h-40 items-end gap-3" role="img" aria-label="Weekly created and completed tasks">
          {wk.map((w) => (
            <div key={w.k} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-32 w-full items-end gap-1">
                <span className="block flex-1 border-2 border-ink bg-blue" style={{ height: `${(w.created / wmax) * 100}%` }} title={`${w.created} created`} />
                <span className="block flex-1 border-2 border-ink bg-green" style={{ height: `${(w.completed / wmax) * 100}%` }} title={`${w.completed} completed`} />
              </div>
              <span className="font-mono text-xs">{w.k}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 font-mono text-xs"><span className="mr-1 inline-block size-3 border-2 border-ink bg-blue" /> created <span className="mx-1 inline-block size-3 border-2 border-ink bg-green" /> completed</p>
      </section>
    </div>
  );
}
