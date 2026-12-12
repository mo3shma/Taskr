import { currentBoard } from "@/lib/boards";
import Link from "next/link";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, roadmapItemTasks, roadmapSuggestions, tasks } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { aiEnabled } from "@/lib/ai";
import { loadRoadmap, recentNotes, MONTH_NAMES, QUARTER_MONTHS, type RoadmapItem } from "@/lib/roadmap";
import { pctOf } from "@/components/roadmap-gantt";
import { RoadmapLanes, type Lane } from "@/components/roadmap-lanes";
import { Kpi, Donut, C } from "@/components/charts";
import { clearNotes, createItem, decideSuggestion, deleteItem, runAiReview, updateItem } from "./actions";

const field = "min-h-11 border-2 border-ink bg-card px-2 text-sm";
const STATUS_COLOR: Record<string, string> = { planned: "#c9a7ff", active: "#7be0a0", done: "#5ed6c7", dropped: "#d0d0d0" };

function Progress({ i }: { i: RoadmapItem }) {
  const pct = i.total ? Math.round((i.done / i.total) * 100) : i.status === "done" ? 100 : 0;
  return (
    <div className="mt-1 flex items-center gap-2 font-mono text-[11px]">
      <div className="h-3 flex-1 border-2 border-ink bg-card"><div className="h-full bg-green" style={{ width: `${pct}%` }} /></div>
      <span>{i.total ? `${i.done}/${i.total}` : "no tasks"} · {pct}%</span>
    </div>
  );
}

export default async function RoadmapPage({ searchParams }: { searchParams: Promise<{ year?: string; project?: string }> }) {
  const me = await requireUser();
  const canEdit = (me as { role?: string }).role !== "viewer";
  const sp = await searchParams;
  const board = await currentBoard();
  const boardId = board.id;
  const year = Number(sp.year) || board.year;
  const projectId = sp.project || null;
  const ai = aiEnabled();

  const [projectList, items, notes, sugs, candidateTasks] = await Promise.all([
    db.select({ id: projects.id, name: projects.name, color: projects.color }).from(projects).where(eq(projects.boardId, boardId)).orderBy(asc(projects.name)),
    loadRoadmap(year, projectId, boardId),
    recentNotes(year, projectId, boardId),
    db.select().from(roadmapSuggestions).where(and(eq(roadmapSuggestions.boardId, boardId), eq(roadmapSuggestions.status, "pending"), eq(roadmapSuggestions.year, year), projectId ? eq(roadmapSuggestions.projectId, projectId) : sql`true`)).orderBy(asc(roadmapSuggestions.createdAt)),
    db.select({ id: tasks.id, title: tasks.title }).from(tasks)
      .where(and(eq(tasks.boardId, boardId), sql`${tasks.parentId} is null`, ne(tasks.status, "done"), projectId ? eq(tasks.projectId, projectId) : sql`true`))
      .orderBy(sql`${tasks.dueEnd} asc nulls last`).limit(40),
  ]);
  const linkedIds = [...new Set(items.flatMap((i) => i.taskIds))];
  const linkedTitles = new Map(linkedIds.length ? (await db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(inArray(tasks.id, linkedIds))).map((t) => [t.id, `${t.title.slice(0, 70)}${t.status === "done" ? " (done)" : ""}`]) : []);

  const unplannedRows = await db.select({ id: tasks.id, title: tasks.title, projectId: tasks.projectId, due: tasks.dueEnd }).from(tasks)
    .where(and(eq(tasks.boardId, boardId), sql`${tasks.parentId} is null`, ne(tasks.status, "done"), sql`${tasks.projectId} is not null`, projectId ? eq(tasks.projectId, projectId) : sql`true`,
      sql`not exists (select 1 from ${roadmapItemTasks} r where r.task_id = ${tasks.id})`))
    .orderBy(sql`${tasks.dueEnd} asc nulls last`).limit(400);
  const taskInfo = new Map(linkedIds.length ? (await db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(inArray(tasks.id, linkedIds))).map((t) => [t.id, t]) : []);
  const laneOf = (pid: string | null, name: string, color: string): Lane => ({
    id: pid, name, color,
    items: items.filter((i) => (i.projectId ?? null) === pid).map((i) => ({
      id: i.id, title: i.title, notes: i.notes, periodType: i.periodType, period: i.period, status: i.status, total: i.total, done: i.done,
      tasks: i.taskIds.map((id) => taskInfo.get(id)).filter((t): t is NonNullable<typeof t> => !!t),
    })),
    unplanned: unplannedRows.filter((t) => t.projectId === pid).slice(0, 25).map((t) => ({ id: t.id, title: t.title, due: t.due })),
  });
  const lanes: Lane[] = [
    ...projectList.filter((p) => !projectId || p.id === projectId).map((p) => laneOf(p.id, p.name, p.color)),
    ...(items.some((i) => !i.projectId) ? [laneOf(null, "General (no project)", "#9a9a94")] : []),
  ];
  const nowD = new Date();
  const todayPos = nowD.getFullYear() === year ? ((nowD.getMonth() + (nowD.getDate() - 1) / 31) / 12) * 100 : null;

  const q = (y: number, p: string | null) => `/roadmap?year=${y}${p ? `&project=${p}` : ""}`;
  const yearItems = items.filter((i) => i.periodType === "year");

  function ItemCard({ i }: { i: RoadmapItem }) {
    return (
      <details className="border-2 border-ink bg-card" style={{ borderLeft: `8px solid ${STATUS_COLOR[i.status]}` }}>
        <summary className="cursor-pointer p-2 text-sm font-bold">
          {i.title}
          <Progress i={i} />
        </summary>
        {canEdit ? (
          <form action={updateItem} className="grid gap-2 border-t-2 border-ink p-2">
            <input type="hidden" name="id" value={i.id} />
            <input name="title" defaultValue={i.title} required className={field} />
            <select name="status" defaultValue={i.status} className={field}>
              {["planned", "active", "done", "dropped"].map((s) => <option key={s}>{s}</option>)}
            </select>
            <textarea name="notes" defaultValue={i.notes ?? ""} rows={3} placeholder="Notes" className="border-2 border-ink bg-card p-2 text-sm" />
            <label className="grid gap-1 text-xs font-bold">Linked tasks (hold Ctrl or Cmd for several)
              <select name="taskIds" multiple defaultValue={i.taskIds} className="min-h-32 border-2 border-ink bg-card p-1 text-xs">
                {candidateTasks.map((t) => <option key={t.id} value={t.id}>{t.title.slice(0, 80)}</option>)}
                {i.taskIds.filter((id) => !candidateTasks.some((t) => t.id === id)).map((id) => <option key={id} value={id}>{linkedTitles.get(id) ?? id.slice(0, 8)}</option>)}
              </select>
            </label>
            <div className="flex gap-2">
              <button className="brut-btn">Save</button>
              <button formAction={deleteItem} className="brut-btn" style={{ background: "#ff5c5c", color: "#111" }}>Delete</button>
            </div>
          </form>
        ) : (
          i.notes && <p className="border-t-2 border-ink p-2 text-sm">{i.notes}</p>
        )}
      </details>
    );
  }

  return (
    <div className="grid max-w-6xl gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Planned phases</h1>
        <Link href="/pipeline" className="text-sm font-semibold underline">← Pipeline (live)</Link>
        <Link className="brut-btn" href={q(year - 1, projectId)}>‹</Link>
        <span className="font-mono text-lg font-bold">{year}</span>
        <Link className="brut-btn" href={q(year + 1, projectId)}>›</Link>
        <div className="flex flex-wrap gap-2">
          <Link href={q(year, null)} className={`border-2 border-ink px-2 py-1 text-sm font-bold ${!projectId ? "bg-yellow" : "bg-card"}`}>All projects</Link>
          {projectList.map((p) => (
            <Link key={p.id} href={q(year, p.id)} className={`border-2 border-ink px-2 py-1 text-sm font-bold ${projectId === p.id ? "bg-yellow" : "bg-card"}`}>{p.name}</Link>
          ))}
        </div>
      </div>

      {(() => {
        const live = items.filter((i) => i.status !== "dropped");
        const avg = live.length ? Math.round(live.reduce((a, i) => a + pctOf(i), 0) / live.length) : 0;
        const by = (st: string) => items.filter((i) => i.status === st).length;
        return (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi label="Plan items" value={live.length} hint={`${items.filter((i) => i.periodType === "year").length} year goal(s)`} color={C.blue} />
              <Kpi label="Average progress" value={`${avg}%`} color={C.green} />
              <Kpi label="Active now" value={by("active")} color={C.teal} />
              <Kpi label="Done" value={by("done")} hint={`${by("planned")} still planned`} color={C.violet} />
            </div>
            <RoadmapLanes lanes={lanes} year={year} canEdit={canEdit} todayPos={todayPos} />
            <div className="grid gap-4 md:grid-cols-2">
              <section className="brut-card grid gap-2 p-4">
                <h2 className="text-lg font-bold">Progress by quarter</h2>
                {[1, 2, 3, 4].map((qn) => {
                  const its = items.filter((i) => i.status !== "dropped" && ((i.periodType === "quarter" && i.period === qn) || (i.periodType === "month" && QUARTER_MONTHS[qn].includes(i.period))));
                  const p = its.length ? Math.round(its.reduce((a, i) => a + pctOf(i), 0) / its.length) : 0;
                  return (
                    <div key={qn} className="grid grid-cols-[2rem_1fr_6rem] items-center gap-2 text-sm">
                      <b>Q{qn}</b>
                      <span className="h-4 border-2 border-ink bg-card"><span className="block h-full" style={{ width: `${p}%`, background: C.green }} /></span>
                      <span className="text-right font-mono text-xs">{p}% · {its.length} item{its.length === 1 ? "" : "s"}</span>
                    </div>
                  );
                })}
              </section>
              <section className="brut-card p-4">
                <h2 className="mb-2 text-lg font-bold">Status mix</h2>
                <Donut center={String(items.length)} unit="items" data={[
                  { label: "Planned", value: by("planned"), color: "#8e6bd8" }, { label: "Active", value: by("active"), color: "#2fbf71" },
                  { label: "Done", value: by("done"), color: "#1fb5a8" }, { label: "Dropped", value: by("dropped"), color: "#9a9a9a" },
                ]} />
              </section>
            </div>
          </>
        );
      })()}

      {canEdit && (
        <section className="brut-card grid gap-3 p-4">
          <h2 className="text-lg font-bold">AI planner {!ai && <span className="font-mono text-xs text-muted">(add GEMINI_API_KEY to enable)</span>}</h2>
          <form action={runAiReview} className="flex flex-wrap gap-2">
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="projectId" value={projectId ?? ""} />
            <button name="mode" value="draft" disabled={!ai} className="brut-btn disabled:opacity-50">Draft roadmap from tasks</button>
            <button name="mode" value="review" disabled={!ai} className="brut-btn disabled:opacity-50">Analyze and suggest edits</button>
          </form>
          {sugs.length > 0 && (
            <ul className="grid gap-2">
              {sugs.map((s) => {
                const p = s.payload as { action: string; title?: string; periodType?: string; period?: number; itemId?: string; status?: string; taskIds?: string[] };
                const target = items.find((i) => i.id === p.itemId);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 border-2 border-ink bg-card p-2 text-sm">
                    <span className="border-2 border-ink bg-yellow px-1.5 font-mono text-xs uppercase">{p.action}</span>
                    <span className="font-bold">{p.title ?? target?.title ?? "item"}</span>
                    {p.periodType && <span className="font-mono text-xs">{p.periodType === "year" ? "year" : p.periodType === "quarter" ? `Q${p.period}` : MONTH_NAMES[(p.period ?? 1) - 1]}</span>}
                    {!!p.taskIds?.length && <span className="font-mono text-xs">{p.taskIds.length} tasks</span>}
                    {s.rationale && <span className="w-full text-xs text-muted">{s.rationale}</span>}
                    <form action={decideSuggestion} className="ml-auto flex gap-2">
                      <input type="hidden" name="id" value={s.id} />
                      <button name="decision" value="accept" className="brut-btn" style={{ background: "#7be0a0" }}>Accept</button>
                      <button name="decision" value="reject" className="brut-btn">Reject</button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          {notes.map((n) => {
            const lines = n.body.split("\n").map((l) => l.replace(/^[\s*\-•#>]+/, "").replace(/\*\*/g, "").trim()).filter((l) => l.length > 3).slice(0, 6);
            return (
              <div key={n.id} className="grid gap-1.5 border-2 border-ink bg-card p-3 text-sm" style={{ borderLeft: "8px solid #f5a524" }}>
                <div className="font-mono text-xs uppercase text-muted">{n.kind === "analysis" ? "AI analysis" : "AI planning notes"} · {n.createdAt.toISOString().slice(0, 10)}</div>
                <ul className="grid gap-1">{lines.map((l, i) => <li key={i} className="flex gap-2"><span aria-hidden>▸</span><span>{l.length > 180 ? `${l.slice(0, 177)}…` : l}</span></li>)}</ul>
                <form action={clearNotes}><input type="hidden" name="id" value={n.id} /><button className="font-mono text-xs underline">dismiss</button></form>
              </div>
            );
          })}
        </section>
      )}

      {canEdit && (
        <form action={createItem} className="brut-card flex flex-wrap items-end gap-2 p-4">
          <input type="hidden" name="year" value={year} />
          <input type="hidden" name="projectId" value={projectId ?? ""} />
          <label className="grid flex-1 gap-1 text-xs font-bold">Plan item
            <input name="title" required placeholder="e.g. Launch mobile app" className={field} />
          </label>
          <label className="grid gap-1 text-xs font-bold">Level
            <select name="periodType" className={field}><option value="year">Year</option><option value="quarter">Quarter</option><option value="month">Month</option></select>
          </label>
          <label className="grid gap-1 text-xs font-bold">Period (Q 1-4 / month 1-12)
            <input name="period" type="number" min={0} max={12} defaultValue={1} className={`${field} w-24`} />
          </label>
          <button className="brut-btn">Add</button>
        </form>
      )}

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">Year goals</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {yearItems.length === 0 && <p className="font-mono text-sm text-muted">No yearly goals yet.</p>}
          {yearItems.map((i) => <ItemCard key={i.id} i={i} />)}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((qn) => (
          <section key={qn} className="brut-card grid content-start gap-2 p-3">
            <h3 className="text-lg font-bold">Q{qn}</h3>
            {items.filter((i) => i.periodType === "quarter" && i.period === qn).map((i) => <ItemCard key={i.id} i={i} />)}
            {QUARTER_MONTHS[qn].map((m) => (
              <div key={m} className="grid gap-1.5 border-t-2 border-dashed border-ink pt-2">
                <div className="font-mono text-xs font-bold uppercase">{MONTH_NAMES[m - 1]}</div>
                {items.filter((i) => i.periodType === "month" && i.period === m).map((i) => <ItemCard key={i.id} i={i} />)}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
