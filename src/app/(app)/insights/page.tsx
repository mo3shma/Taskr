import Link from "next/link";
import { requireUser } from "@/lib/session";
import { aiEnabled } from "@/lib/ai";
import { AiPanel } from "@/components/ai-panel";
import { C, Donut, HeatStrip, Kpi, Legend, StackBars, Trend } from "@/components/charts";
import { loadInsights } from "@/lib/insights-data";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";
import { loadAiRead } from "@/lib/ai-cache";
import { currentBoardId } from "@/lib/boards";
import { aiRead, askQuestion } from "./actions";

export default async function InsightsPage() {
  await requireUser();
  const boardId = await currentBoardId();
  const columns = withNone(await getSections(boardId));
  const [d, cached] = await Promise.all([loadInsights(boardId), loadAiRead(boardId)]);
  const k = d.kpi;
  const total = k.open + k.done;
  const rate = total ? Math.round((k.done / total) * 100) : 0;
  const sections = columns.map((c) => ({ label: c.label, value: d.sections.find((s) => s.k === c.value)?.open ?? 0, color: c.color })).filter((s) => s.value > 0);
  const aging = ["1-7 days", "8-14 days", "15-30 days", "30+ days"].map((label) => ({ label, n: d.aging.find((a) => a.k === label)?.n ?? 0 }));
  const net = k.done30 - k.created30;

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-bold">Insights</h1>
        <p className="text-xs text-muted">Live numbers from your tasks (top-level tasks only). The AI read uses titles, names and counts, never descriptions.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi label="Open" value={k.open} hint={`${rate}% of all tasks done`} color={C.blue} />
        <Kpi label="Done, 30 days" value={k.done30} hint={`${k.created30} created`} color={C.green} spark={d.weeks.map((w) => w.completed)} />
        <Kpi label="Overdue" value={k.overdue} hint={k.overdue ? "needs attention" : "all on time"} color={k.overdue ? C.red : C.green} />
        <Kpi label="Due in 7 days" value={k.due7} color={C.amber} />
        <Kpi label="Net flow, 30 days" value={`${net > 0 ? "+" : ""}${net}`} hint={net >= 0 ? "closing faster than opening" : "backlog is growing"} color={net >= 0 ? C.green : C.red} />
        <Kpi label="Avg time to finish" value={k.avg_days != null ? `${k.avg_days}d` : "n/a"} hint="tasks done in 30 days" color={C.violet} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          <section className="brut-card grid gap-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Created vs completed, 12 weeks</h2>
              <Legend items={[{ label: "Created", color: C.blue, dashed: true }, { label: "Completed", color: C.green }]} />
            </div>
            <Trend data={d.weeks} />
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="brut-card grid content-start gap-3 p-4">
              <h2 className="text-lg font-bold">Where open work sits</h2>
              <Donut data={sections} center={String(k.open)} />
            </section>
            <section className="brut-card grid content-start gap-3 p-4">
              <h2 className="text-lg font-bold">How late is late</h2>
              <HeatStrip cells={aging} />
              <p className="text-xs text-muted">{k.overdue ? `${k.overdue} open task(s) are past due.` : "Nothing is overdue."}</p>
            </section>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="brut-card p-4">
              <h2 className="mb-2 text-lg font-bold">Workload by person</h2>
              <StackBars rows={d.people.map((p) => ({ label: p.name, a: p.open - p.overdue, b: p.overdue }))} a={C.blue} b={C.red} aLabel="On track" bLabel="Overdue" />
            </section>
            <section className="brut-card p-4">
              <h2 className="mb-2 text-lg font-bold">By department</h2>
              <StackBars rows={d.dept.map((x) => ({ label: x.k, a: x.open, b: x.done30 }))} a={C.violet} b={C.green} aLabel="Open" bLabel="Done, 30 days" />
            </section>
          </div>
        </div>

        <div className="grid content-start gap-4">
          <AiPanel enabled={aiEnabled()} read={aiRead} ask={askQuestion} initial={cached?.read} initialAt={cached?.at} />
          <section className="brut-card p-4">
            <h2 className="mb-2 text-lg font-bold">Due this week</h2>
            <ul className="grid gap-1.5 text-sm">
              {d.upcoming.length === 0 && <li className="text-muted">Nothing due in the next 7 days.</li>}
              {d.upcoming.map((u, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 border-2 border-ink px-1 text-center font-mono text-[11px]" style={{ background: u.days <= 1 ? "#ffd2d2" : "transparent", color: u.days <= 1 ? "#111" : undefined }}>{u.days === 0 ? "today" : `${u.days}d`}</span>
                  <span className="min-w-0 flex-1 truncate" title={u.title}>{u.title}</span>
                  <span className="hidden shrink-0 text-xs text-muted sm:inline">{u.who?.split(",")[0]}</span>
                </li>
              ))}
            </ul>
            <Link href="/calendar" className="mt-2 inline-block text-xs underline">Open calendar</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
