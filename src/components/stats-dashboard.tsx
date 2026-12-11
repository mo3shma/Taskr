"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { getDrill, getStats } from "@/app/(app)/stats/actions";
import type { DrillKind, loadStats } from "@/lib/stats-data";
import { C, DrillPanel, Donut, HBars, HeatCells, Legend, LineChart, Stat, SERIES, type DrillItem } from "./viz";

type Data = Awaited<ReturnType<typeof loadStats>>;
type Col = { value: string; label: string; color: string };
type Sel = { kind: DrillKind; key: string; title: string; series?: "created" | "completed" } | null;

const RANGES = [[30, "Last 30 days"], [90, "Last 90 days"], [180, "Last 6 months"], [365, "Last year"], [1095, "All time"]] as const;

export function StatsDashboard({ initial, columns }: { initial: Data; columns: Col[] }) {
  const [data, setData] = useState(initial);
  const [days, setDays] = useState(initial.filter.days);
  const [secs, setSecs] = useState<string[]>(initial.filter.sections);
  const [sel, setSel] = useState<Sel>(null);
  const [items, setItems] = useState<DrillItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, start] = useTransition();
  const first = useRef(true);
  const drillRef = useRef<HTMLDivElement>(null);
  const names = Object.fromEntries(columns.map((c) => [c.value, c.label]));

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    start(async () => { setData(await getStats({ days, sections: secs })); });
    setSel(null);
  }, [days, secs]);

  function pick(s: NonNullable<Sel>) {
    if (sel && sel.kind === s.kind && sel.key === s.key && sel.series === s.series) return setSel(null);
    setSel(s);
    setLoading(true);
    getDrill({ days, sections: secs, kind: s.kind, key: s.key, series: s.series }).then((r) => { setItems(r); setLoading(false); setTimeout(() => drillRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50); });
  }

  const k = data.kpi;
  const colOf = (key: string) => columns.find((c) => c.value === key);
  const secRows = columns.map((c) => { const r = data.sections.find((s) => s.k === c.value); return { key: c.value, label: c.label, color: c.color, open: r?.open ?? 0, done: r?.done ?? 0 }; }).filter((r) => r.open + r.done > 0);
  const aging = ["1-7 days", "8-14 days", "15-30 days", "30+ days"].map((l) => ({ key: l, label: l, n: data.aging.find((a) => a.k === l)?.n ?? 0 }));
  const unitWord = data.unit === "month" ? "month" : "week";
  const rate = k.total ? Math.round((k.done / k.total) * 100) : 0;
  const net = k.done_range - k.created;

  return (
    <div className="grid gap-4" style={{ opacity: pending ? 0.7 : 1, transition: "opacity .2s" }}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted">Date range
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="min-h-9 rounded-md border border-ink/30 bg-card px-2 text-sm text-ink">
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <details className="relative">
          <summary className="flex min-h-9 cursor-pointer list-none items-center rounded-md border border-ink/30 bg-card px-3 text-sm">
            Sections: {secs.length === 0 ? "all" : `${secs.length} selected`}
          </summary>
          <div className="absolute left-0 top-10 z-30 grid max-h-72 w-56 gap-1 overflow-auto rounded-lg border border-ink/20 bg-card p-2 shadow-xl">
            <button type="button" className="rounded px-2 py-1 text-left text-xs underline" onClick={() => setSecs([])}>All sections</button>
            {columns.map((c) => (
              <label key={c.value} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent/60">
                <input type="checkbox" checked={secs.includes(c.value)} onChange={(e) => setSecs((s) => (e.target.checked ? [...s, c.value] : s.filter((x) => x !== c.value)))} />
                <span className="size-2.5 rounded-sm" style={{ background: c.color }} />{c.label}
              </label>
            ))}
          </div>
        </details>
        <p className="text-xs text-muted">Click any bar, slice, tile or point to see the tasks behind it. Top-level tasks only.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Total" value={k.total} hint={`${rate}% done`} />
        <Stat label="Open" value={k.open} color={C.blue} onClick={() => pick({ kind: "status", key: "open", title: "Open tasks" })} active={sel?.kind === "status" && sel.key === "open"} />
        <Stat label="Done" value={k.done} color={C.green} onClick={() => pick({ kind: "status", key: "done", title: "Done tasks" })} active={sel?.kind === "status" && sel.key === "done"} />
        <Stat label="Overdue" value={k.overdue} color={k.overdue ? C.red : C.green} onClick={() => pick({ kind: "status", key: "overdue", title: "Overdue tasks" })} active={sel?.kind === "status" && sel.key === "overdue"} />
        <Stat label="Created in range" value={k.created} color={C.violet} spark={data.series.map((s) => s.created)} />
        <Stat label="Net flow" value={net} hint={net >= 0 ? "closing faster than opening" : "backlog growing"} color={net >= 0 ? C.green : C.red} />
      </div>

      <section className="brut-card grid gap-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Created vs completed per {unitWord}</h2>
          <Legend items={[{ label: "Created", color: C.blue, dashed: true }, { label: "Completed", color: C.green }]} />
        </div>
        <LineChart data={data.series} series={[{ key: "created", label: "Created", color: C.blue, dashed: true }, { key: "completed", label: "Completed", color: C.green, area: true }]}
          onSelect={(i) => pick({ kind: "period", key: data.series[i].start, title: `Completed in ${unitWord} of ${data.series[i].k}`, series: "completed" })} />
        <p className="text-xs text-muted">Click a point to list what was completed in that {unitWord}.</p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="brut-card grid content-start gap-3 p-4">
          <h2 className="text-lg font-bold">Open work by section</h2>
          <Donut data={secRows.map((r) => ({ key: r.key, label: r.label, value: r.open, color: r.color }))} center={k.open} onSelect={(key) => pick({ kind: "section", key, title: `Open in ${colOf(key)?.label ?? key}` })} selected={sel?.kind === "section" ? sel.key : null} />
        </section>
        <section className="brut-card grid content-start gap-3 p-4">
          <h2 className="text-lg font-bold">How late is late</h2>
          <HeatCells cells={aging} onSelect={(key) => pick({ kind: "aging", key, title: `Overdue ${key}` })} selected={sel?.kind === "aging" ? sel.key : null} />
        </section>
        <section className="brut-card grid content-start gap-3 p-4">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Workload by person</h2><Legend items={[{ label: "On track", color: C.blue }, { label: "Overdue", color: C.red }]} /></div>
          <HBars rows={data.people.map((p) => ({ key: p.k, label: p.k, parts: [{ label: "On track", value: p.open - p.overdue, color: C.blue }, { label: "Overdue", value: p.overdue, color: C.red }] }))}
            onSelect={(key) => pick({ kind: "person", key, title: `Open tasks of ${key}` })} selected={sel?.kind === "person" ? sel.key : null} />
        </section>
        <section className="brut-card grid content-start gap-3 p-4">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">By department</h2><Legend items={[{ label: "Open", color: C.violet }, { label: "Done", color: C.green }]} /></div>
          <HBars rows={data.labels.map((l) => ({ key: l.k, label: l.k, parts: [{ label: "Open", value: l.open, color: C.violet }, { label: "Done", value: l.done, color: C.green }] }))}
            onSelect={(key) => pick({ kind: "label", key, title: `Open in ${key}` })} selected={sel?.kind === "label" ? sel.key : null} />
        </section>
        <section className="brut-card grid content-start gap-3 p-4 md:col-span-2">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">By region</h2><Legend items={[{ label: "Open", color: SERIES[2] }, { label: "Done", color: C.green }]} /></div>
          <HBars rows={data.regions.map((l) => ({ key: l.k, label: l.k, parts: [{ label: "Open", value: l.open, color: SERIES[2] }, { label: "Done", value: l.done, color: C.green }] }))}
            onSelect={(key) => pick({ kind: "region", key, title: `Open in ${key}` })} selected={sel?.kind === "region" ? sel.key : null} />
        </section>
      </div>

      {sel && <div ref={drillRef}><DrillPanel title={sel.title} items={items} loading={loading} onClose={() => setSel(null)} sectionNames={names} /></div>}
    </div>
  );
}
