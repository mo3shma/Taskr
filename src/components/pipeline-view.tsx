"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { CountUp } from "@/components/viz";
import { STAGES, type PipeTask, type Stage } from "@/lib/pipeline";

export type PipeLane = { id: string | null; name: string; color: string; tasks: PipeTask[] };

const PRIO: Record<string, string> = { high: "#e5484d", medium: "#f5a524", low: "#9a9a94" };
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const daysAgo = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / 86400000);

function Chip({ t, color }: { t: PipeTask; color: string }) {
  return (
    <Link href={`/tasks/${t.id}`} className="block rounded-xl border bg-card p-2.5 text-sm transition-transform hover:-translate-y-0.5 hover:shadow-md"
      style={{ borderColor: t.overdue ? "#e5484d" : "color-mix(in srgb, var(--ink) 18%, transparent)", borderLeft: `5px solid ${color}` }}>
      <div className="line-clamp-2 font-semibold leading-snug">{t.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {t.assignee ? (
          <span className="flex items-center gap-1" title={t.assignee}>
            <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[10px] font-bold" aria-hidden>{initials(t.assignee)}</span>
            <span className="max-w-[7rem] truncate">{t.assignee}</span>
          </span>
        ) : <span className="text-muted">Unassigned</span>}
        <span className="flex items-center gap-1"><span className="inline-block size-2 rounded-full" style={{ background: PRIO[t.priority] }} aria-hidden />{t.priority}</span>
        {t.due && <span className={t.overdue ? "font-bold text-[#c2272d] dark:text-[#ff8a8e]" : ""}>{t.overdue ? "Overdue " : "Due "}{t.due.slice(5)}</span>}
        {t.subTotal > 0 && (
          <span className="flex items-center gap-1" title={`${t.subDone} of ${t.subTotal} sub-tasks done`}>
            <span className="h-1.5 w-8 overflow-hidden rounded-full bg-accent"><span className="block h-full" style={{ width: `${(t.subDone / t.subTotal) * 100}%`, background: color }} /></span>
            {t.subDone}/{t.subTotal}
          </span>
        )}
      </div>
    </Link>
  );
}

export function PipelineView({ lanes, boardName, today }: { lanes: PipeLane[]; boardName: string; today: string }) {
  const [who, setWho] = useState("");
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<Stage | null>(null);
  const [showHold, setShowHold] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [more, setMore] = useState<Record<string, boolean>>({});

  const people = [...new Map(lanes.flatMap((l) => l.tasks).filter((t) => t.assigneeId).map((t) => [t.assigneeId!, t.assignee!])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const keep = (t: PipeTask) =>
    (!who || t.assigneeId === who) && (!q || t.title.toLowerCase().includes(q.toLowerCase())) &&
    (t.stage !== "done" || !t.doneAt || daysAgo(t.doneAt, today) <= 30) && (showHold || t.stage !== "hold");
  const view = lanes.map((l) => ({ ...l, tasks: l.tasks.filter(keep) })).filter((l) => l.tasks.length > 0);
  const all = view.flatMap((l) => l.tasks);
  const count = (s: Stage, ts = all) => ts.filter((t) => t.stage === s).length;
  const overdue = all.filter((t) => t.overdue).length;
  const total = all.length || 1;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Pipeline</h1>
        <span className="text-sm text-muted">What the team is building right now · {boardName}</span>
        <Link href="/roadmap" className="ml-auto text-sm font-semibold underline">Planned phases by project →</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {STAGES.map((s) => (
          <button key={s.key} type="button" aria-pressed={focus === s.key} onClick={() => setFocus(focus === s.key ? null : s.key)}
            className={`rounded-2xl border p-3 text-left transition ${focus === s.key ? "ring-2 ring-ink" : "hover:-translate-y-0.5"}`}
            style={{ background: `color-mix(in srgb, ${s.color} 22%, var(--card))`, borderColor: s.color }}>
            <div className="text-xs font-bold uppercase tracking-wide">{s.label}</div>
            <div className="text-3xl font-black leading-tight"><CountUp value={count(s.key)} /></div>
            <div className="text-xs">{s.hint}</div>
          </button>
        ))}
        <div className="rounded-2xl border border-ink/20 bg-card p-3">
          <div className="text-xs font-bold uppercase tracking-wide">Overdue</div>
          <div className="text-3xl font-black leading-tight"><CountUp value={overdue} /></div>
          <div className="text-xs">open and past due</div>
        </div>
      </div>

      <div className="flex h-3 overflow-hidden rounded-full bg-accent" role="img" aria-label={STAGES.map((s) => `${s.label} ${count(s.key)}`).join(", ")}>
        {STAGES.map((s) => (
          <div key={s.key} className="rm-anim origin-left transition-[width] duration-700" style={{ width: `${(count(s.key) / total) * 100}%`, background: s.color, animation: "rm-grow .6s ease-out both" }} title={`${s.label}: ${count(s.key)}`} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a task" aria-label="Find a task" className="min-h-10 w-48 rounded-xl border border-ink/25 bg-card pl-8 pr-2 text-sm" />
        </label>
        <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Owner" className="min-h-10 rounded-xl border border-ink/25 bg-card px-2 text-sm">
          <option value="">Everyone</option>
          {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <label className="flex min-h-10 items-center gap-1.5 text-sm"><input type="checkbox" checked={showHold} onChange={(e) => setShowHold(e.target.checked)} /> Show on hold</label>
        <span className="text-xs text-muted">Done shows the last 30 days.</span>
      </div>

      {view.length === 0 && <p className="rounded-2xl border border-ink/20 bg-card p-6 text-center text-sm">Nothing matches. Tasks appear here once they belong to a project.</p>}

      {view.map((lane) => {
        const key = lane.id ?? "none";
        const done = count("done", lane.tasks);
        const live = lane.tasks.filter((t) => t.stage !== "hold").length || 1;
        const pct = Math.round((done / live) * 100);
        const isClosed = closed[key];
        return (
          <section key={key} className="rounded-3xl border border-ink/15 bg-card" aria-label={lane.name}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-t-3xl px-4 py-3" style={{ background: `color-mix(in srgb, ${lane.color} 16%, var(--card))` }}>
              <button type="button" aria-expanded={!isClosed} onClick={() => setClosed((c) => ({ ...c, [key]: !c[key] }))} className="flex min-h-9 items-center gap-2 text-lg font-bold">
                {isClosed ? <ChevronRight size={18} aria-hidden /> : <ChevronDown size={18} aria-hidden />}
                <span className="inline-block size-3 rounded-full" style={{ background: lane.color }} aria-hidden />{lane.name}
              </button>
              <span className="text-sm">{lane.tasks.length} task{lane.tasks.length === 1 ? "" : "s"} · {pct}% done</span>
              <div className="flex h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-black/10 md:max-w-xs" aria-hidden>
                {STAGES.map((s) => <div key={s.key} style={{ width: `${(count(s.key, lane.tasks) / lane.tasks.length) * 100}%`, background: s.color }} />)}
              </div>
            </div>
            {!isClosed && (
              <div className="grid gap-3 p-3 md:grid-cols-4">
                {STAGES.map((s) => {
                  const ts = lane.tasks.filter((t) => t.stage === s.key).sort((a, b) => (s.key === "done" ? (b.doneAt ?? "").localeCompare(a.doneAt ?? "") : 0));
                  const k = `${key}:${s.key}`;
                  const shown = more[k] ? ts : ts.slice(0, 6);
                  return (
                    <div key={s.key} className={`grid content-start gap-2 transition-opacity ${focus && focus !== s.key ? "opacity-40" : ""}`}>
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                        <span className="inline-block size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />{s.label}<span className="font-normal">{ts.length}</span>
                      </h3>
                      {ts.length === 0 && <p className="rounded-xl border border-dashed border-ink/25 px-2 py-3 text-center text-xs text-muted">Nothing here</p>}
                      {shown.map((t) => <Chip key={t.id} t={t} color={lane.color} />)}
                      {ts.length > 6 && (
                        <button type="button" onClick={() => setMore((m) => ({ ...m, [k]: !m[k] }))} className="min-h-9 rounded-xl text-xs font-bold hover:bg-accent">
                          {more[k] ? "Show fewer" : `Show ${ts.length - 6} more`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
