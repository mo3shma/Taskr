"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Plus, Sparkles, X } from "lucide-react";
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
import { deleteItem, moveItem, quickCreateItem, runAiReview, setItemStatus, updateItem } from "@/app/(app)/roadmap/actions";

type Status = "planned" | "active" | "done" | "dropped";
export type LaneTask = { id: string; title: string; status: string };
export type LaneItem = {
  id: string; title: string; notes: string | null; periodType: "year" | "quarter" | "month"; period: number; status: Status;
  total: number; done: number; tasks: LaneTask[];
};
export type Lane = { id: string | null; name: string; color: string; items: LaneItem[]; unplanned: { id: string; title: string; due: string | null }[] };

const STATUSES: Status[] = ["planned", "active", "done", "dropped"];
const span = (i: Pick<LaneItem, "periodType" | "period">): [number, number] =>
  i.periodType === "year" ? [1, 12] : i.periodType === "quarter" ? [(i.period - 1) * 3 + 1, (i.period - 1) * 3 + 3] : [i.period, i.period];
const pct = (i: LaneItem) => (i.total ? Math.round((i.done / i.total) * 100) : i.status === "done" ? 100 : 0);
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function Bar({ item, color, canEdit, offset, onOpen, onPointerDown, dragging, index }: {
  item: LaneItem; color: string; canEdit: boolean; offset: number; dragging: boolean; index: number;
  onOpen: () => void; onPointerDown: (e: React.PointerEvent) => void;
}) {
  const [a, b] = span(item);
  const p = pct(item);
  return (
    <div
      role="button" tabIndex={0} aria-label={`${item.title}, ${item.status}, ${p}% done. Press Enter for details.`}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      onPointerDown={canEdit && item.periodType !== "year" ? onPointerDown : undefined}
      onClick={(e) => { if (!dragging) onOpen(); else e.preventDefault(); }}
      className={`rm-anim absolute inset-y-1 origin-left overflow-hidden rounded-lg border-2 ${item.status === "planned" ? "border-dashed" : "border-solid"} ${canEdit && item.periodType !== "year" ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer"} ${dragging ? "z-20 shadow-lg" : ""}`}
      style={{
        left: `calc(${((a - 1) / 12) * 100}% + ${offset}px)`, width: `${((b - a + 1) / 12) * 100}%`,
        borderColor: color, background: `color-mix(in srgb, ${color} 22%, var(--card))`,
        animation: `rm-grow .5s ${Math.min(index, 10) * 40}ms ease-out both`, opacity: item.status === "dropped" ? 0.45 : 1,
      }}
      title={`${item.title}: ${p}%`}
    >
      <div className="h-full transition-[width] duration-500" style={{ width: `${p}%`, background: color, opacity: 0.85 }} />
      <span className="absolute inset-y-0 left-1 flex items-center gap-1">
        <span className="flex items-center gap-1 rounded-md bg-card px-1.5 py-px text-[11px] font-bold text-ink">
          {item.status === "done" && <Check size={11} aria-hidden />}
          {item.status === "active" && <span className="rm-anim size-1.5 rounded-full" style={{ background: color, animation: "rm-pulse 1.6s infinite" }} aria-hidden />}
          {p}%
        </span>
      </span>
    </div>
  );
}

export function RoadmapLanes({ lanes, year, canEdit, todayPos }: { lanes: Lane[]; year: number; canEdit: boolean; todayPos: number | null }) {
  const [state, setState] = useState(lanes);
  const [prev, setPrev] = useState(lanes);
  if (prev !== lanes) { setPrev(lanes); setState(lanes); }
  const [open, setOpen] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showDropped, setShowDropped] = useState(false);
  const [drag, setDrag] = useState<{ id: string; dx: number } | null>(null);
  const [, start] = useTransition();
  const moved = useRef(false);
  const [toast, setToast] = useState("");

  const all = state.flatMap((l) => l.items.map((i) => ({ item: i, lane: l })));
  const current = open ? all.find((x) => x.item.id === open) : undefined;

  function patch(id: string, f: (i: LaneItem) => LaneItem) {
    setState((ls) => ls.map((l) => ({ ...l, items: l.items.map((i) => (i.id === id ? f(i) : i)) })));
  }
  function say(m: string) { setToast(m); setTimeout(() => setToast(""), 3500); }

  function onBarDown(item: LaneItem) {
    return (e: React.PointerEvent) => {
      const track = (e.currentTarget as HTMLElement).parentElement; if (!track) return;
      const colW = track.getBoundingClientRect().width / 12;
      const step = item.periodType === "quarter" ? colW * 3 : colW;
      const x0 = e.clientX; moved.current = false;
      const move = (ev: PointerEvent) => {
        const dx = ev.clientX - x0;
        if (Math.abs(dx) > 4) moved.current = true;
        setDrag({ id: item.id, dx });
      };
      const up = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
        const steps = Math.round((ev.clientX - x0) / step);
        setDrag(null);
        setTimeout(() => { moved.current = false; }, 0);
        if (!steps) return;
        const next = item.periodType === "quarter" ? clamp(item.period + steps, 1, 4) : clamp(item.period + steps, 1, 12);
        if (next === item.period) return;
        patch(item.id, (i) => ({ ...i, period: next }));
        start(async () => { try { await moveItem({ id: item.id, periodType: item.periodType, period: next }); } catch { setState(lanes); say("Could not move it."); } });
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    };
  }

  function add(lane: Lane, title: string, month: number, taskId?: string) {
    const tmp = `tmp-${Date.now()}`;
    setState((ls) => ls.map((l) => (l.id === lane.id ? { ...l, items: [...l.items, { id: tmp, title, notes: null, periodType: "month", period: month, status: "planned", total: taskId ? 1 : 0, done: 0, tasks: [] }], unplanned: taskId ? l.unplanned.filter((t) => t.id !== taskId) : l.unplanned } : l)));
    start(async () => { try { await quickCreateItem({ title, projectId: lane.id, year, periodType: "month", period: month, taskId }); } catch { setState(lanes); say("Could not add it."); } });
  }

  return (
    <section className="brut-card grid gap-3 p-3 sm:p-4" aria-label={`Roadmap ${year} by project`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Roadmap {year} by project</h2>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border-2 border-dashed border-ink" />planned</span>
          <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border-2 border-ink" />active / done</span>
          <label className="flex items-center gap-1"><input type="checkbox" checked={showDropped} onChange={(e) => setShowDropped(e.target.checked)} /> show dropped</label>
          {canEdit && <span className="text-muted">Drag a month or quarter bar to reschedule it. Click a bar for details.</span>}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-[9rem_1fr] gap-2 sm:grid-cols-[12rem_1fr]">
            <div />
            <div className="grid grid-cols-12 border-b border-ink/30 text-[10px] font-bold uppercase text-muted">
              {MONTH_NAMES.map((m) => <div key={m} className="border-l border-ink/15 px-1">{m}</div>)}
            </div>
          </div>

          {state.length === 0 && <p className="py-4 text-sm text-muted">No projects yet. Create one on the Projects page, then plan it here.</p>}
          {state.map((lane) => {
            const key = lane.id ?? "none";
            const live = lane.items.filter((i) => i.status !== "dropped");
            const rows = lane.items.filter((i) => showDropped || i.status !== "dropped").sort((x, y) => span(x)[0] - span(y)[0] || span(y)[1] - span(x)[1]);
            const avg = live.length ? Math.round(live.reduce((s, i) => s + pct(i), 0) / live.length) : 0;
            const isClosed = collapsed[key];
            return (
              <div key={key} className="mt-3 rounded-xl border border-ink/20">
                <div className="flex flex-wrap items-center gap-2 rounded-t-xl px-3 py-2" style={{ background: `color-mix(in srgb, ${lane.color} 18%, var(--card))` }}>
                  <button type="button" onClick={() => setCollapsed((c) => ({ ...c, [key]: !c[key] }))} aria-expanded={!isClosed} className="flex min-h-8 items-center gap-1.5 font-bold">
                    {isClosed ? <ChevronRight size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
                    <span className="inline-block size-3 rounded-full" style={{ background: lane.color }} aria-hidden />
                    {lane.name}
                  </button>
                  <span className="text-xs">{live.length} item{live.length === 1 ? "" : "s"} · {avg}% avg</span>
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-black/10"><span className="block h-full transition-[width] duration-700" style={{ width: `${avg}%`, background: lane.color }} /></span>
                  {canEdit && lane.id && (
                    <form action={runAiReview} className="ml-auto">
                      <input type="hidden" name="year" value={year} /><input type="hidden" name="projectId" value={lane.id} />
                      <button name="mode" value="draft" className="flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-bold hover:bg-black/10" title="Ask the AI to draft a plan for this project">
                        <Sparkles size={14} aria-hidden /> Plan this project
                      </button>
                    </form>
                  )}
                </div>
                {!isClosed && (
                  <div className="p-2">
                    {rows.length === 0 && <p className="px-2 py-2 text-sm text-muted">Nothing planned yet.</p>}
                    {rows.map((i, idx) => (
                      <div key={i.id} className="grid grid-cols-[9rem_1fr] items-center gap-2 border-b border-ink/10 py-0.5 sm:grid-cols-[12rem_1fr]">
                        <button type="button" onClick={() => setOpen(i.id)} className="truncate text-left text-xs font-semibold hover:underline" title={i.title}>{i.title}</button>
                        <div className="relative h-8"
                          style={{ backgroundImage: "repeating-linear-gradient(90deg, transparent 0 calc(100%/12 - 1px), color-mix(in srgb, var(--ink) 12%, transparent) calc(100%/12 - 1px) calc(100%/12))" }}>
                          <Bar item={i} color={lane.color} canEdit={canEdit} index={idx} dragging={drag?.id === i.id} offset={drag?.id === i.id ? drag.dx : 0}
                            onOpen={() => { if (!moved.current) setOpen(i.id); }} onPointerDown={onBarDown(i)} />
                          {todayPos != null && <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#e5484d]" style={{ left: `${todayPos}%` }} />}
                        </div>
                      </div>
                    ))}
                    {canEdit && <AddRow lane={lane} onAdd={add} />}
                    {canEdit && lane.unplanned.length > 0 && (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer text-xs font-bold text-muted">{lane.unplanned.length} open task{lane.unplanned.length === 1 ? "" : "s"} not on the roadmap</summary>
                        <ul className="mt-1 grid gap-1">
                          {lane.unplanned.map((t) => (
                            <li key={t.id} className="flex items-center gap-2 rounded-md bg-accent/50 px-2 py-1">
                              <span className="min-w-0 flex-1 truncate" title={t.title}>{t.title}</span>
                              <button type="button" onClick={() => add(lane, t.title, t.due ? Number(t.due.slice(5, 7)) : new Date().getMonth() + 1, t.id)} className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold hover:bg-accent">
                                <Plus size={12} aria-hidden /> Add to roadmap
                              </button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#111] px-4 py-2 text-sm text-white shadow-lg md:bottom-4">{toast}</div>}

      {current && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(null)}>
          <aside role="dialog" aria-label={`${current.item.title} details`} onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-md overflow-y-auto bg-bg p-4 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase text-muted">{current.lane.name} · {current.item.periodType === "year" ? "Year goal" : current.item.periodType === "quarter" ? `Q${current.item.period}` : MONTH_NAMES[current.item.period - 1]} {year}</p>
                <h3 className="text-xl font-bold leading-tight">{current.item.title}</h3>
              </div>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="flex size-10 shrink-0 items-center justify-center rounded-md hover:bg-accent"><X size={20} /></button>
            </div>
            <div className="mb-3">
              <div className="h-3 overflow-hidden rounded-full bg-accent"><div className="h-full transition-[width] duration-500" style={{ width: `${pct(current.item)}%`, background: current.lane.color }} /></div>
              <p className="mt-1 text-xs text-muted">{current.item.total ? `${current.item.done} of ${current.item.total} linked tasks done` : "No tasks linked yet"} · {pct(current.item)}%</p>
            </div>
            {canEdit && (
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Status">
                {STATUSES.map((s) => (
                  <button key={s} type="button" aria-pressed={current.item.status === s}
                    onClick={() => { patch(current.item.id, (i) => ({ ...i, status: s })); start(async () => { await setItemStatus({ id: current.item.id, status: s }); }); }}
                    className={`min-h-9 rounded-full border px-3 text-sm font-semibold capitalize ${current.item.status === s ? "border-transparent bg-ink text-bg" : "border-ink/30 hover:bg-accent"}`}>{s}</button>
                ))}
              </div>
            )}
            <h4 className="mb-1 text-sm font-bold">Linked tasks</h4>
            <ul className="mb-3 grid max-h-72 gap-1 overflow-y-auto text-sm">
              {current.item.tasks.length === 0 && <li className="text-muted">None. Edit the item to link tasks.</li>}
              {current.item.tasks.map((t) => (
                <li key={t.id}><Link href={`/tasks/${t.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
                  <span className={`inline-block size-2.5 rounded-full ${t.status === "done" ? "bg-emerald-600" : t.status === "in_progress" ? "bg-[#f5c242]" : "bg-ink/30"}`} aria-hidden />
                  <span className="truncate">{t.title}</span>
                </Link></li>
              ))}
            </ul>
            {canEdit ? (
              <form action={updateItem} className="grid gap-2 border-t border-ink/20 pt-3">
                <input type="hidden" name="id" value={current.item.id} />
                <input type="hidden" name="status" value={current.item.status} />
                {current.item.tasks.map((t) => <input key={t.id} type="hidden" name="taskIds" value={t.id} />)}
                <label className="grid gap-1 text-xs font-bold">Title<input name="title" defaultValue={current.item.title} required className="min-h-10 rounded-md border border-ink/30 bg-card px-2 text-sm font-normal" /></label>
                <label className="grid gap-1 text-xs font-bold">Notes<textarea name="notes" defaultValue={current.item.notes ?? ""} rows={4} className="rounded-md border border-ink/30 bg-card p-2 text-sm font-normal" /></label>
                <div className="flex gap-2">
                  <button className="brut-btn">Save</button>
                  <button formAction={deleteItem} className="brut-btn" style={{ background: "#ff5c5c", color: "#111" }}>Delete</button>
                </div>
              </form>
            ) : (
              current.item.notes && <p className="border-t border-ink/20 pt-3 text-sm">{current.item.notes}</p>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}

function AddRow({ lane, onAdd }: { lane: Lane; onAdd: (lane: Lane, title: string, month: number) => void }) {
  const [title, setTitle] = useState("");
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => { e.preventDefault(); if (title.trim()) { onAdd(lane, title.trim(), month); setTitle(""); } }}
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Add a plan item to ${lane.name}`} aria-label={`New plan item for ${lane.name}`} className="min-h-9 min-w-0 flex-1 rounded-md border border-ink/30 bg-card px-2 text-sm" />
      <select value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Month" className="min-h-9 rounded-md border border-ink/30 bg-card px-2 text-sm">
        {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
      <button className="brut-btn !min-h-9" aria-label="Add plan item"><Plus size={14} aria-hidden /> Add</button>
    </form>
  );
}
