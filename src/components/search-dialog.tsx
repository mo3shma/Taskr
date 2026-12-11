"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search as SearchIcon, SlidersHorizontal, X } from "lucide-react";
import { searchOptions, searchTasks, type SearchHit, type SearchOptions } from "@/app/(app)/search/actions";

const sel = "min-h-10 w-full rounded-md border border-ink/30 bg-card px-2 text-sm";
const MATCH: Record<SearchHit["match"], string> = { title: "title", text: "text", comment: "comment" };

/** Global search (Cmd/Ctrl+K): tasks and sub-tasks by title, text and comments, with filters. */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [showF, setShowF] = useState(false);
  const [opts, setOpts] = useState<SearchOptions | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const set = (k: string) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => setF((o) => ({ ...o, [k]: e.target.value }));

  useEffect(() => { searchOptions().then(setOpts); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const active = Object.values(f).filter(Boolean).length;
  useEffect(() => {
    const id = ++seq.current;
    const filters = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
    if (q.trim().length < 2 && !active) return;
    const run = () => setBusy(true);
    run();
    const t = setTimeout(() => {
      searchTasks({ q, ...filters }).then((r) => { if (id === seq.current) { setHits(r); setBusy(false); } }).catch(() => { if (id === seq.current) setBusy(false); });
    }, 220);
    return () => clearTimeout(t);
  }, [q, f, active]);

  const shown = hits !== null && (q.trim().length >= 2 || active > 0);
  function open(id: string) { onClose(); router.push(`/tasks/${id}`); }

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/40 sm:items-start sm:px-4 sm:py-[8vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="Search">
      <div className="flex w-full max-w-2xl flex-col overflow-hidden bg-card shadow-2xl sm:max-h-[80dvh] sm:rounded-xl sm:border sm:border-ink/20">
        <div className="flex items-center gap-2 border-b border-ink/10 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
          <SearchIcon size={18} className="shrink-0 text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks, sub-tasks, text and comments…" className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none" aria-label="Search" />
          <button type="button" onClick={() => setShowF((s) => !s)} aria-pressed={showF} className={`flex min-h-10 items-center gap-1 rounded-md px-2 text-sm ${active ? "bg-accent font-semibold" : "text-muted"}`}>
            <SlidersHorizontal size={16} /> Filters{active ? ` (${active})` : ""}
          </button>
          <button type="button" onClick={onClose} aria-label="Close search" className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-accent"><X size={18} /></button>
        </div>
        {showF && (
          <div className="grid grid-cols-2 gap-2 border-b border-ink/10 p-3 text-xs font-medium text-muted sm:grid-cols-3">
            <label className="grid gap-1">Board<select value={f.boardId ?? ""} onChange={set("boardId")} className={sel}><option value="">All boards</option>{opts?.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="grid gap-1">Section<select value={f.section ?? ""} onChange={set("section")} className={sel}><option value="">Any</option><option value="none">No section</option>{opts?.sections.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></label>
            <label className="grid gap-1">Assignee<select value={f.assignee ?? ""} onChange={set("assignee")} className={sel}><option value="">Anyone</option>{opts?.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="grid gap-1">Status<select value={f.status ?? ""} onChange={set("status")} className={sel}><option value="">Any</option><option value="open">Open</option><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label>
            <label className="grid gap-1">Label<select value={f.label ?? ""} onChange={set("label")} className={sel}><option value="">Any</option>{opts?.labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
            <label className="grid gap-1">Region<select value={f.region ?? ""} onChange={set("region")} className={sel}><option value="">Any</option>{opts?.regions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
            <label className="grid gap-1">Project<select value={f.project ?? ""} onChange={set("project")} className={sel}><option value="">Any</option>{opts?.projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.board ? ` (${p.board})` : ""}</option>)}</select></label>
            <label className="grid gap-1">Show<select value={f.subtasks ?? ""} onChange={set("subtasks")} className={sel}><option value="">Tasks and sub-tasks</option><option value="top">Tasks only</option><option value="only">Sub-tasks only</option></select></label>
            <label className="grid gap-1">Due from<input type="date" value={f.from ?? ""} onChange={set("from")} className={sel} /></label>
            <label className="grid gap-1">Due to<input type="date" value={f.to ?? ""} onChange={set("to")} className={sel} /></label>
            {active > 0 && <button type="button" onClick={() => setF({})} className="col-span-2 min-h-10 text-left text-sm underline sm:col-span-3">Clear filters</button>}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto p-2" aria-live="polite">
          {(hits === null || (q.trim().length < 2 && !active)) && <p className="p-4 text-sm text-muted">Type at least 2 letters, or pick a filter. Searches titles, text and comments, including sub-tasks.</p>}
          {shown && hits.length === 0 && !busy && <p className="p-4 text-sm text-muted">No tasks found.</p>}
          <ul className="grid gap-0.5">
            {shown && hits.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => open(h.id)} className="grid w-full gap-0.5 rounded-md px-3 py-2 text-left hover:bg-accent/60 focus-visible:bg-accent/60">
                  <span className="flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate font-medium ${h.status === "done" ? "text-muted" : ""}`}>{h.title}</span>
                    {h.match !== "title" && <span className="shrink-0 rounded bg-accent px-1.5 text-[11px]">in {MATCH[h.match]}</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    {h.parent && <span>Sub-task of {h.parent}</span>}
                    <span>{h.board}</span><span>{h.sectionName ?? "No section"}</span>
                    <span>{h.status === "done" ? "Done" : h.status === "in_progress" ? "In progress" : "Open"}</span>
                    {h.who && <span>{h.who.split(",")[0]}</span>}{h.due && <span>due {h.due.slice(5)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {shown && hits.length >= 40 && <p className="p-2 text-center text-xs text-muted">Showing the first 40. Narrow it with filters.</p>}
        </div>
      </div>
    </div>
  );
}
