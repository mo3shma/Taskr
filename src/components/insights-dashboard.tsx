"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { getDrill } from "@/app/(app)/stats/actions";
import type { DrillKind, loadStats } from "@/lib/stats-data";
import type { Insights } from "@/lib/insights-data";
import { C, DrillPanel, Donut, HBars, HeatCells, Legend, LineChart, Stat, type DrillItem } from "./viz";

type Data = Awaited<ReturnType<typeof loadStats>>;
type Col = { value: string; label: string; color: string };
type Sel = { kind: DrillKind; key: string; title: string; series?: "created" | "completed" } | null;

/** Insights: KPIs, 12-week trend, workload and due-this-week, all clickable. The AI panel is passed in as a slot. */
export function InsightsDashboard({ data, ins, columns, ai }: { data: Data; ins: Insights; columns: Col[]; ai: React.ReactNode }) {
  const [sel, setSel] = useState<Sel>(null);
  const [items, setItems] = useState<DrillItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const names = Object.fromEntries(columns.map((c) => [c.value, c.label]));
  const k = ins.kpi;

  function pick(s: NonNullable<Sel>) {
    if (sel && sel.kind === s.kind && sel.key === s.key) return setSel(null);
    setSel(s); setLoading(true);
    getDrill({ days: data.filter.days, sections: [], kind: s.kind, key: s.key, series: s.series }).then((r) => { setItems(r); setLoading(false); setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50); });
  }
  const total = k.open + k.done;
  const rate = total ? Math.round((k.done / total) * 100) : 0;
  const net = k.done30 - k.created30;
  const secs = columns.map((c) => ({ key: c.value, label: c.label, color: c.color, value: data.sections.find((s) => s.k === c.value)?.open ?? 0 })).filter((s) => s.value > 0);
  const aging = ["1-7 days", "8-14 days", "15-30 days", "30+ days"].map((l) => ({ key: l, label: l, n: ins.aging.find((a) => a.k === l)?.n ?? 0 }));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Open" value={k.open} hint={`${rate}% of all tasks done`} color={C.blue} onClick={() => pick({ kind: "status", key: "open", title: "Open tasks" })} />
        <Stat label="Done, 30 days" value={k.done30} hint={`${k.created30} created`} color={C.green} spark={data.series.map((w) => w.completed)} />
        <Stat label="Overdue" value={k.overdue} hint={k.overdue ? "tap to see them" : "all on time"} color={k.overdue ? C.red : C.green} onClick={() => pick({ kind: "status", key: "overdue", title: "Overdue tasks" })} />
        <Stat label="Due in 7 days" value={k.due7} color={C.amber} />
        <Stat label="Net flow, 30 days" value={net} hint={net >= 0 ? "closing faster than opening" : "backlog is growing"} color={net >= 0 ? C.green : C.red} />
        <Stat label="Avg time to finish" value={k.avg_days} suffix="d" hint="tasks done in 30 days" color={C.violet} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          <section className="brut-card grid gap-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Created vs completed</h2>
              <Legend items={[{ label: "Created", color: C.blue, dashed: true }, { label: "Completed", color: C.green }]} />
            </div>
            <LineChart data={data.series} series={[{ key: "created", label: "Created", color: C.blue, dashed: true }, { key: "completed", label: "Completed", color: C.green, area: true }]}
              onSelect={(i) => pick({ kind: "period", key: data.series[i].start, title: `Completed in the ${data.unit} of ${data.series[i].k}`, series: "completed" })} />
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="brut-card grid content-start gap-3 p-4">
              <h2 className="text-lg font-bold">Where open work sits</h2>
              <Donut data={secs} center={k.open} onSelect={(key) => pick({ kind: "section", key, title: `Open in ${names[key] ?? key}` })} selected={sel?.kind === "section" ? sel.key : null} />
            </section>
            <section className="brut-card grid content-start gap-3 p-4">
              <h2 className="text-lg font-bold">How late is late</h2>
              <HeatCells cells={aging} onSelect={(key) => pick({ kind: "aging", key, title: `Overdue ${key}` })} selected={sel?.kind === "aging" ? sel.key : null} />
              <p className="text-xs text-muted">{k.overdue ? `${k.overdue} open task(s) are past due.` : "Nothing is overdue."}</p>
            </section>
          </div>
          <section className="brut-card grid gap-2 p-4">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Workload by person</h2><Legend items={[{ label: "On track", color: C.blue }, { label: "Overdue", color: C.red }]} /></div>
            <HBars rows={data.people.map((p) => ({ key: p.k, label: p.k, parts: [{ label: "On track", value: p.open - p.overdue, color: C.blue }, { label: "Overdue", value: p.overdue, color: C.red }] }))}
              onSelect={(key) => pick({ kind: "person", key, title: `Open tasks of ${key}` })} selected={sel?.kind === "person" ? sel.key : null} />
          </section>
          {sel && <div ref={ref}><DrillPanel title={sel.title} items={items} loading={loading} onClose={() => setSel(null)} sectionNames={names} /></div>}
        </div>

        <div className="grid content-start gap-4">
          {ai}
          <section className="brut-card p-4">
            <h2 className="mb-2 text-lg font-bold">Due this week</h2>
            <ul className="grid gap-1.5 text-sm">
              {ins.upcoming.length === 0 && <li className="text-muted">Nothing due in the next 7 days.</li>}
              {ins.upcoming.map((u, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 rounded border border-ink/30 px-1 text-center font-mono text-[11px]" style={{ background: u.days <= 1 ? "#ffd2d2" : "transparent", color: u.days <= 1 ? "#111" : undefined }}>{u.days === 0 ? "today" : `${u.days}d`}</span>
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
