"use client";

import { useActionState } from "react";
import Link from "next/link";
import { CountUp, useTip } from "@/components/viz";
import { importCommercial } from "@/app/(app)/commercial/actions";
import type { MonthPoint, Range, Totals } from "@/lib/commercial";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const pctf = (n: number) => `${(n * 100).toFixed(1)}%`;

type TileDef = { key: string; label: string; value: number | null; prev: number | null; kind: "usd" | "int" | "pct" | "churn"; hint?: string; accent: string; dark?: boolean };

function Delta({ cur, prev, kind, label }: { cur: number | null; prev: number | null; kind: TileDef["kind"]; label: string }) {
  if (cur == null || prev == null || (prev === 0 && kind !== "pct" && kind !== "churn")) return <span className="text-xs">no data for {label}</span>;
  const isPts = kind === "pct" || kind === "churn";
  const d = isPts ? (cur - prev) * (kind === "pct" ? 100 : 1) : ((cur - prev) / Math.abs(prev)) * 100;
  const goodUp = kind !== "churn";
  const good = d === 0 ? null : goodUp ? d > 0 : d < 0;
  const txt = `${d > 0 ? "▲" : d < 0 ? "▼" : "■"} ${Math.abs(d).toFixed(1)}${isPts ? " pts" : "%"}`;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className={`rounded-full px-2 py-0.5 font-bold ${good === null ? "bg-black/15" : good ? "bg-[#2CBC85] text-[#1E1E1E]" : "bg-[#F9457B] text-white"}`}>{txt}</span>
      <span>vs {label}</span>
    </span>
  );
}

function Tile({ t, cmpLabel }: { t: TileDef; cmpLabel: string }) {
  const fig = t.value == null ? "n/a" : null;
  return (
    <div className="rounded-3xl p-4 sm:p-5" style={{ background: t.accent, color: t.dark ? "#fff" : "#1E1E1E" }}>
      <div className="text-xs font-bold uppercase tracking-wide">{t.label}</div>
      <div className="my-1 text-[1.9rem] font-black leading-tight sm:text-[2.25rem]">
        {fig ?? (
          <>
            {t.kind === "usd" && "$"}
            <CountUp value={t.kind === "pct" ? (t.value as number) * 100 : (t.value as number)} decimals={t.kind === "pct" ? 1 : t.kind === "churn" ? 2 : 0} suffix={t.kind === "pct" ? "%" : t.kind === "churn" ? "%" : ""} />
          </>
        )}
      </div>
      <Delta cur={t.value} prev={t.prev} kind={t.kind} label={cmpLabel} />
      {t.hint && <div className="mt-1 text-xs">{t.hint}</div>}
    </div>
  );
}

function MonthBars({ title, points, pick, fmt, color }: {
  title: string; points: MonthPoint[]; pick: (p: MonthPoint) => number | null; fmt: (n: number) => string; color: string;
}) {
  const { show, hide, node } = useTip();
  const vals = points.map((p) => pick(p));
  const max = Math.max(1e-9, ...vals.map((v) => (v == null ? 0 : v)));
  const min = Math.min(0, ...vals.map((v) => (v == null ? 0 : v)));
  const H = 180; const span = max - min;
  const y0 = (max / span) * H; // baseline
  return (
    <section className="rounded-3xl border border-ink/15 bg-card p-4" aria-label={title}>
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">{title}</h3>
      <div className="relative" style={{ height: H + 44 }}>
        <div className="absolute inset-x-0 border-t border-ink/30" style={{ top: 18 + y0 }} />
        <div className="absolute inset-0 grid grid-cols-12 gap-1.5 sm:gap-2" style={{ paddingTop: 18, paddingBottom: 22 }}>
          {points.map((p, i) => {
            const v = vals[i];
            const h = v == null ? 0 : (Math.abs(v) / span) * H;
            return (
              <div key={p.month} className="relative" onMouseMove={(e) => show(e, <div><b>{p.label}{p.partial ? " (partial)" : ""}</b><br />{v == null ? "No data" : fmt(v)}</div>)} onMouseLeave={hide}>
                {v != null && (
                  <>
                    <div className="absolute inset-x-0 text-center text-[10px] font-bold sm:text-xs" style={{ top: v >= 0 ? y0 - h - 16 : y0 + h + 1 }}>{fmt(v)}</div>
                    <div className="absolute inset-x-0 rounded-t-xl transition-[height] duration-700"
                      style={{
                        top: v >= 0 ? y0 - h : y0, height: h, background: p.partial ? `repeating-linear-gradient(135deg, ${color} 0 6px, color-mix(in srgb, ${color} 45%, var(--card)) 6px 12px)` : color,
                        borderRadius: v >= 0 ? "12px 12px 0 0" : "0 0 12px 12px",
                      }} />
                  </>
                )}
                <div className="absolute inset-x-0 bottom-[-22px] text-center text-[10px] font-semibold text-muted sm:text-xs">{p.label}</div>
              </div>
            );
          })}
        </div>
      </div>
      {points.some((p) => p.partial) && <p className="mt-1 text-xs text-muted">Hatched bar: month still in progress.</p>}
      {node}
    </section>
  );
}

function ImportForm() {
  const [state, action, pending] = useActionState(importCommercial, null);
  return (
    <details className="rounded-2xl border border-ink/15 bg-card p-3 text-sm">
      <summary className="cursor-pointer font-bold">Upload data (admin)</summary>
      <form action={action} className="mt-2 grid gap-2">
        <p className="text-xs text-muted">Upload the dashboard history JSON (the file with start, net, conv, spend, base, adds, churn, gm0). Days already stored are replaced.</p>
        <input type="file" name="file" accept="application/json,.json" aria-label="History JSON file" className="text-sm" />
        <textarea name="json" rows={3} placeholder="…or paste the JSON copied from the ARPU+ Campaign Dashboard (Send to Taskr button)" aria-label="Pasted JSON" className="w-full rounded-xl border border-ink/15 bg-card p-2 font-mono text-xs" />
        <button disabled={pending} className="brut-btn w-fit">{pending ? "Importing…" : "Import"}</button>
        {state && <p role="status" className={`text-sm ${state.ok ? "" : "font-bold"}`}>{state.msg}</p>}
      </form>
    </details>
  );
}

export function CommercialDashboard({ range, totals, prev, months, endDay, startDay, year, isAdmin, ingestReady }: {
  range: Range; totals: Totals; prev: Totals | null; months: MonthPoint[]; endDay: string; startDay: string; year: number; isAdmin: boolean; ingestReady: boolean;
}) {
  const cmp = "same days last year";
  const tiles: TileDef[] = [
    { key: "net", label: "Net revenue", value: totals.net, prev: prev?.net ?? null, kind: "usd", accent: "#3660FA", dark: true },
    { key: "conv", label: "Conversions", value: totals.conv, prev: prev?.conv ?? null, kind: "int", accent: "#FBFCFF" },
    { key: "spend", label: "Marketing spend", value: totals.spend, prev: prev?.spend ?? null, kind: "usd", accent: "#FDC54C" },
    { key: "gm0pct", label: "GM0 %", value: totals.gm0Pct, prev: prev?.gm0Pct ?? null, kind: "pct", accent: "#2CBC85", hint: `GM0 ${usd(totals.gm0)}` },
    { key: "base", label: "Total base (end of period)", value: totals.base, prev: prev?.base ?? null, kind: "int", accent: "#1E1E1E", dark: true },
    { key: "adds", label: "Net adds", value: totals.adds, prev: prev?.adds ?? null, kind: "int", accent: "#E3EAFF" },
    { key: "churn", label: "Churn (daily avg)", value: totals.churn, prev: prev?.churn ?? null, kind: "churn", accent: "#F9457B" },
    { key: "avgSpend", label: "Avg daily spend", value: totals.avgSpend, prev: prev?.avgSpend ?? null, kind: "usd", accent: "#FFEAC5" },
  ];
  const tabs: { id: Range; label: string }[] = [{ id: "mtd", label: "Month to date" }, { id: "qtd", label: "Quarter to date" }, { id: "ytd", label: "Year to date" }];
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Commercial</h1>
        <div role="tablist" aria-label="Period" className="flex gap-1 rounded-full bg-accent p-1">
          {tabs.map((t) => (
            <Link key={t.id} href={`/commercial?range=${t.id}`} role="tab" aria-selected={range === t.id} scroll={false}
              className={`min-h-9 rounded-full px-3 py-1.5 text-sm font-bold ${range === t.id ? "" : "hover:bg-card"}`} style={range === t.id ? { background: "var(--primary)", color: "var(--on-primary, #fff)" } : undefined}>{t.label}</Link>
          ))}
        </div>
        <p className="text-sm text-muted">{startDay} to {endDay} · {totals.days} day{totals.days === 1 ? "" : "s"} of data</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => <Tile key={t.key} t={t} cmpLabel={cmp} />)}
      </div>

      <div className="grid gap-3">
        <MonthBars title={`Net revenue by month ${year}`} points={months} pick={(p) => p.net} fmt={(n) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`)} color="#3660FA" />
        <MonthBars title={`GM0 by month ${year}`} points={months} pick={(p) => p.gm0} fmt={(n) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`)} color="#2CBC85" />
        <MonthBars title={`GM0 % by month ${year}`} points={months} pick={(p) => p.gm0Pct} fmt={(n) => pctf(n)} color="#F9457B" />
      </div>

      {isAdmin && (
        <div className="grid gap-2">
          <ImportForm />
          <p className="text-xs text-muted">{ingestReady ? "Automatic updates: the helper can POST to /api/commercial/ingest with the ingest token." : "Automatic updates are off until an admin sets COMMERCIAL_INGEST_TOKEN in Vercel (a long random value, at least 20 characters)."}</p>
        </div>
      )}
    </div>
  );
}
