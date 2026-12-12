"use client";

/**
 * Interactive chart kit (SVG + GSAP, no chart library). Every chart animates in, shows a hover tooltip and can report clicks.
 * Reused by Stats, Insights, Roadmap and the future Commercial/Financials tab.
 */
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

export const C = { blue: "#4f8fe8", green: "#2fbf71", red: "#e5484d", amber: "#f5a524", violet: "#8e6bd8", teal: "#1fb5a8", pink: "#e56fa6", gray: "#9a9a94" };
export const SERIES = [C.blue, C.green, C.amber, C.violet, C.pink, C.teal, C.red, C.gray];

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- tooltip ---------- */
type Tip = { x: number; y: number; body: React.ReactNode } | null;
export function useTip() {
  const [tip, setTip] = useState<Tip>(null);
  const show = (e: { clientX: number; clientY: number }, body: React.ReactNode) => setTip({ x: e.clientX, y: e.clientY, body });
  const hide = () => setTip(null);
  const node = tip ? (
    <div className="pointer-events-none fixed z-[60] max-w-60 rounded-md border border-ink/20 bg-card px-2.5 py-1.5 text-xs shadow-lg"
      style={{ left: Math.min(tip.x + 14, (typeof window !== "undefined" ? window.innerWidth : 1200) - 250), top: tip.y + 14 }}>
      {tip.body}
    </div>
  ) : null;
  return { show, hide, node };
}

/* ---------- animated number ---------- */
export function CountUp({ value, suffix = "", decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) { el.textContent = fmt(value); prev.current = value; return; }
    const o = { v: prev.current };
    const t = gsap.to(o, { v: value, duration: 0.8, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); } });
    prev.current = value;
    return () => { t.kill(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, suffix, decimals]);
  return <span ref={ref}>{fmt(0)}</span>;
}

/* ---------- KPI tile ---------- */
export function Stat({ label, value, suffix, decimals, hint, color, onClick, active, spark }: {
  label: string; value: number | null; suffix?: string; decimals?: number; hint?: string; color?: string; onClick?: () => void; active?: boolean; spark?: number[];
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} data-reveal
      className={`brut-card relative overflow-hidden p-3 text-left ${onClick ? "cursor-pointer" : ""} ${active ? "ring-2 ring-ink" : ""}`}>
      <div className="font-mono text-[11px] uppercase text-muted">{label}</div>
      <div className="text-3xl font-bold leading-tight" style={color ? { color: `color-mix(in srgb, ${color} 62%, var(--ink))` } : undefined}>
        {value == null ? "n/a" : <CountUp value={value} suffix={suffix} decimals={decimals} />}
      </div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
      {spark && spark.length > 1 && <MiniSpark data={spark} color={color ?? C.blue} />}
    </Tag>
  );
}

function MiniSpark({ data, color }: { data: number[]; color: string }) {
  const w = 100, h = 24, max = Math.max(1, ...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} className="absolute right-2 top-2 h-6 w-20 opacity-80" preserveAspectRatio="none" aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" /></svg>;
}

/* ---------- horizontal (stacked) bars ---------- */
export type BarRow = { key: string; label: string; parts: { label: string; value: number; color: string }[] };
export function HBars({ rows, onSelect, selected, empty = "No data." }: { rows: BarRow[]; onSelect?: (key: string) => void; selected?: string | null; empty?: string }) {
  const root = useRef<HTMLUListElement>(null);
  const { show, hide, node } = useTip();
  const max = Math.max(1, ...rows.map((r) => r.parts.reduce((a, p) => a + p.value, 0)));
  const sig = rows.map((r) => r.key + r.parts.map((p) => p.value).join(",")).join("|");
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const bars = el.querySelectorAll<HTMLElement>("[data-bar]");
    const t = gsap.fromTo(bars, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power3.out", stagger: 0.03, transformOrigin: "left center" });
    return () => { t.kill(); };
  }, [sig]);
  return (
    <ul ref={root} className="grid gap-1.5">
      {rows.length === 0 && <li className="font-mono text-sm text-muted">{empty}</li>}
      {rows.map((r) => {
        const total = r.parts.reduce((a, p) => a + p.value, 0);
        return (
          <li key={r.key}>
            <button type="button" disabled={!onSelect} onClick={() => onSelect?.(r.key)}
              onMouseMove={(e) => show(e, <><b>{r.label}</b>{r.parts.map((p) => <div key={p.label} className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-sm" style={{ background: p.color }} />{p.label}: <b>{p.value}</b></div>)}</>)}
              onMouseLeave={hide}
              className={`grid w-full grid-cols-[minmax(5rem,8rem)_1fr_2.5rem] items-center gap-2 rounded-md px-1 py-0.5 text-left text-sm transition-colors ${onSelect ? "cursor-pointer hover:bg-accent/60" : "cursor-default"} ${selected === r.key ? "bg-accent" : ""}`}>
              <span className="truncate font-semibold" title={r.label}>{r.label}</span>
              <span className="flex h-4 overflow-hidden rounded-sm bg-ink/10" style={{ width: "100%" }}>
                <span data-bar className="flex h-full" style={{ width: `${(total / max) * 100}%` }}>
                  {r.parts.map((p) => <span key={p.label} style={{ width: total ? `${(p.value / total) * 100}%` : 0, background: p.color }} />)}
                </span>
              </span>
              <span className="text-right font-mono text-xs">{total}</span>
            </button>
          </li>
        );
      })}
      {node}
    </ul>
  );
}

/* ---------- donut ---------- */
export function Donut({ data, center, unit = "open", onSelect, selected }: {
  data: { key: string; label: string; value: number; color: string }[]; center: string | number; unit?: string; onSelect?: (key: string) => void; selected?: string | null;
}) {
  const root = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { show, hide, node } = useTip();
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const r = 42, circ = 2 * Math.PI * r;
  const segs = data.filter((d) => d.value > 0).map((d, i, arr) => ({ ...d, len: (d.value / total) * circ, off: arr.slice(0, i).reduce((a, x) => a + (x.value / total) * circ, 0) }));
  const sig = segs.map((s) => s.key + s.value).join("|");
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const arcs = el.querySelectorAll<SVGCircleElement>("[data-arc]");
    const t = gsap.fromTo(arcs, { strokeDasharray: () => `0 ${circ}` }, { strokeDasharray: (i: number) => `${segs[i].len} ${circ - segs[i].len}`, duration: 0.9, ease: "power3.out", stagger: 0.06 });
    return () => { t.kill(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const h = segs.find((s) => s.key === hover);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg ref={root} viewBox="0 0 120 120" className="size-40 shrink-0" role="img" aria-label="Breakdown chart">
        <circle cx={60} cy={60} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={16} />
        {segs.map((d) => (
          <circle key={d.key} data-arc cx={60} cy={60} r={r} fill="none" stroke={d.color} strokeDasharray={`${d.len} ${circ - d.len}`} strokeDashoffset={-d.off}
            strokeWidth={hover === d.key || selected === d.key ? 21 : 16} transform="rotate(-90 60 60)" style={{ cursor: onSelect ? "pointer" : "default", transition: "stroke-width .15s", opacity: hover && hover !== d.key ? 0.55 : 1 }}
            onMouseEnter={() => setHover(d.key)} onMouseMove={(e) => show(e, <><b>{d.label}</b><div>{d.value} ({Math.round((d.value / total) * 100)}%)</div></>)} onMouseLeave={() => { setHover(null); hide(); }} onClick={() => onSelect?.(d.key)} />
        ))}
        <text x={60} y={58} textAnchor="middle" fontSize={h ? 16 : 20} fontWeight={700} fill="currentColor">{h ? h.value : center}</text>
        <text x={60} y={74} textAnchor="middle" fontSize={8} fill="currentColor" opacity={0.65}>{h ? (h.label.length > 16 ? h.label.slice(0, 15) + "…" : h.label) : unit}</text>
      </svg>
      <ul className="grid min-w-0 flex-1 gap-0.5 text-xs">
        {data.map((d) => (
          <li key={d.key}>
            <button type="button" disabled={!onSelect} onClick={() => onSelect?.(d.key)} onMouseEnter={() => setHover(d.key)} onMouseLeave={() => setHover(null)}
              className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left ${onSelect ? "hover:bg-accent/60" : ""} ${selected === d.key ? "bg-accent" : ""}`}>
              <span className="size-3 shrink-0 rounded-sm border border-ink/30" style={{ background: d.color }} /><span className="min-w-0 flex-1 truncate">{d.label}</span><b className="font-mono">{d.value}</b>
            </button>
          </li>
        ))}
      </ul>
      {node}
    </div>
  );
}

/* ---------- multi-series line chart with crosshair ---------- */
export type LineSeries = { key: string; label: string; color: string; dashed?: boolean; area?: boolean };
export function LineChart<T extends { k: string }>({ data, series, onSelect, height = 200 }: {
  data: (T & Record<string, number | string>)[]; series: LineSeries[]; onSelect?: (index: number, seriesKey: string) => void; height?: number;
}) {
  const W = 900, H = height, L = 34, B = 26, Tp = 10, R = 10;
  const root = useRef<SVGSVGElement>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const { show, hide, node } = useTip();
  const max = Math.max(4, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
  const x = (i: number) => L + (i / Math.max(1, data.length - 1)) * (W - L - R);
  const y = (v: number) => Tp + (1 - v / max) * (H - Tp - B);
  const path = (key: string) => data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(Number(d[key]) || 0)}`).join(" ");
  const sig = data.map((d) => series.map((s) => d[s.key]).join(",")).join("|");
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const lines = el.querySelectorAll<SVGPathElement>("[data-line]");
    const t = gsap.fromTo(lines, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, ease: "power2.out", stagger: 0.15 });
    const a = gsap.fromTo(el.querySelectorAll("[data-area]"), { opacity: 0 }, { opacity: 0.16, duration: 0.8, delay: 0.5 });
    return () => { t.kill(); a.kill(); };
  }, [sig]);
  function move(e: React.MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / (W - L - R)) * (data.length - 1))));
    setIdx(i);
    const d = data[i];
    show(e, <><b>{d.k}</b>{series.map((s) => <div key={s.key} className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full" style={{ background: s.color }} />{s.label}: <b>{Number(d[s.key]) || 0}</b></div>)}</>);
  }
  return (
    <>
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Trend chart" onMouseMove={move} onMouseLeave={() => { setIdx(null); hide(); }}
        onClick={() => idx != null && onSelect?.(idx, series[series.length - 1].key)} style={{ cursor: onSelect ? "pointer" : "default" }}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" strokeOpacity={0.15} />
            <text x={L - 4} y={y(max * f) + 4} textAnchor="end" fontSize={14} fill="currentColor" opacity={0.6}>{Math.round(max * f)}</text>
          </g>
        ))}
        {series.filter((s) => s.area).map((s) => <path key={s.key} data-area d={`${path(s.key)} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={s.color} opacity={0.16} />)}
        {series.map((s) => <path key={s.key} data-line d={path(s.key)} pathLength={1} fill="none" stroke={s.color} strokeWidth={s.dashed ? 2.5 : 3} strokeDasharray={s.dashed ? "0.02 0.015" : "1 1"} strokeLinecap="round" strokeLinejoin="round" />)}
        {idx != null && (
          <g>
            <line x1={x(idx)} x2={x(idx)} y1={Tp} y2={H - B} stroke="currentColor" strokeOpacity={0.3} />
            {series.map((s) => <circle key={s.key} cx={x(idx)} cy={y(Number(data[idx][s.key]) || 0)} r={4.5} fill={s.color} stroke="white" strokeWidth={1.5} />)}
          </g>
        )}
        {data.map((d, i) => (i % Math.ceil(data.length / 8) === 0 ? <text key={d.k + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={14} fill="currentColor" opacity={0.7}>{d.k}</text> : null))}
      </svg>
      {node}
    </>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {items.map((i) => <span key={i.label} className="flex items-center gap-1"><span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 7px)` : i.color }} />{i.label}</span>)}
    </div>
  );
}

/* ---------- heat cells (e.g. overdue age) ---------- */
export function HeatCells({ cells, onSelect, selected }: { cells: { key: string; label: string; n: number }[]; onSelect?: (key: string) => void; selected?: string | null }) {
  const max = Math.max(1, ...cells.map((c) => c.n));
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {cells.map((c) => (
        <button key={c.key} type="button" disabled={!onSelect} onClick={() => onSelect?.(c.key)} data-reveal
          className={`rounded-md border border-ink/20 p-2 text-center transition-transform hover:-translate-y-0.5 ${selected === c.key ? "ring-2 ring-ink" : ""}`}
          style={{ background: `color-mix(in srgb, #e5484d ${c.n ? Math.round(12 + 43 * (c.n / max)) : 4}%, var(--card))` }}>
          <div className="text-xl font-bold"><CountUp value={c.n} /></div>
          <div className="font-mono text-[10px]">{c.label}</div>
        </button>
      ))}
    </div>
  );
}

/* ---------- drill-down list ---------- */
export type DrillItem = { id: string; title: string; section: string | null; status: string; due: string | null; who: string | null };
export function DrillPanel({ title, items, loading, onClose, sectionNames }: { title: string; items: DrillItem[] | null; loading: boolean; onClose: () => void; sectionNames: Record<string, string> }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current && !reduced()) gsap.fromTo(ref.current, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" });
  }, [title]);
  return (
    <section ref={ref} className="brut-card grid gap-2 p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}{items && !loading ? <span className="ml-2 text-sm font-normal text-muted">{items.length >= 40 ? "first 40" : items.length} task{items.length === 1 ? "" : "s"}</span> : null}</h2>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-muted hover:bg-accent">Close</button>
      </div>
      {loading && <p className="text-sm text-muted">Loading…</p>}
      {!loading && items?.length === 0 && <p className="text-sm text-muted">No tasks here.</p>}
      <ul className="grid gap-1 text-sm">
        {items?.map((t) => (
          <li key={t.id}>
            <Link href={`/tasks/${t.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent/60">
              <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
              <span className="hidden shrink-0 text-xs text-muted sm:inline">{t.who?.split(",")[0]}</span>
              <span className="shrink-0 rounded bg-ink/10 px-1.5 text-xs">{t.section ? sectionNames[t.section] ?? t.section : "No section"}</span>
              {t.due && <span className="shrink-0 font-mono text-xs text-muted">{t.due.slice(5)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
