"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

export type Item = { id: string; name: string };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

/** Compact searchable multi-select. Posts one hidden input per selected id under `name`. */
const TONES: Record<string, string> = { blue: "var(--blue)", pink: "var(--pink)", green: "var(--green)", orange: "var(--orange)", accent: "var(--accent)" };

export function MultiSelect({
  name, items: itemsProp, selected, disabled = false, placeholder = "Select…", avatars = false, tone = "accent", onCreate,
}: { name: string; items: Item[]; selected: string[]; disabled?: boolean; placeholder?: string; avatars?: boolean; tone?: keyof typeof TONES; onCreate?: (name: string) => Promise<Item | null> }) {
  const [created, setCreated] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => [...itemsProp, ...created.filter((c) => !itemsProp.some((i) => i.id === c.id))], [itemsProp, created]);
  const [value, setValue] = useState<string[]>(selected);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? items.filter((i) => i.name.toLowerCase().includes(n)) : items;
  }, [items, q]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    root.current?.dispatchEvent(new CustomEvent("autosave", { bubbles: true }));
  }, [value]);
  const typed = q.trim();
  const canCreate = !!onCreate && !disabled && typed.length > 0 && !items.some((i) => i.name.toLowerCase() === typed.toLowerCase());
  async function create() {
    if (!onCreate || busy) return;
    setBusy(true);
    try {
      const it = await onCreate(typed);
      if (it) { setCreated((c) => [...c, it]); setValue((v) => (v.includes(it.id) ? v : [...v, it.id])); setQ(""); }
    } finally { setBusy(false); }
  }
  const toggle = (id: string) => setValue((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  const Badge = ({ n }: { n: string }) =>
    avatars ? <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-blue text-[9px] leading-none font-semibold text-[#111]">{initials(n)}</span> : null;

  return (
    <div ref={root} className="relative">
      {value.map((id) => <input key={id} type="hidden" name={name} value={id} />)}
      <button
        type="button" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="listbox"
        className="flex min-h-8 w-full items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 text-left text-sm hover:bg-accent disabled:opacity-70 disabled:hover:bg-transparent"
      >
        <span className="flex flex-1 flex-wrap items-center gap-1">
          {!value.some((id) => byId.has(id)) && <span className="text-muted">{disabled ? "Empty" : placeholder}</span>}
          {value.map((id) => {
            const it = byId.get(id);
            if (!it) return null;
            return (
              <span key={id} className="inline-flex max-w-full items-center gap-1 rounded py-0.5 pl-1.5 pr-1 text-sm font-medium text-[#111]" style={{ background: avatars ? "transparent" : TONES[tone], color: avatars ? "var(--ink)" : "#111" }}>
                <Badge n={it.name} />
                <span className="truncate">{it.name}</span>
                {!disabled && (
                  <span
                    role="button" tabIndex={0} aria-label={`Remove ${it.name}`}
                    onClick={(e) => { e.stopPropagation(); toggle(id); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); toggle(id); } }}
                    className="flex size-4 items-center justify-center hover:bg-black/10"
                  ><X size={12} /></span>
                )}
              </span>
            );
          })}
        </span>
        {!disabled && <ChevronDown size={14} className="shrink-0 text-muted" />}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 max-w-[85vw] rounded-md border border-ink bg-card shadow-lg">
          <input
            autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && canCreate) { e.preventDefault(); void create(); } }} placeholder={onCreate ? "Search or type a new name…" : "Search…"}
            className="min-h-9 w-full rounded-t-md border-b border-ink bg-card px-2 text-sm outline-none"
          />
          <ul role="listbox" aria-multiselectable className="max-h-56 overflow-y-auto">
            {filtered.length === 0 && !canCreate && <li className="px-2 py-2 text-xs text-muted">No matches</li>}
            {canCreate && (
              <li>
                <button type="button" disabled={busy} onClick={create} className="flex min-h-9 w-full items-center gap-2 px-2 text-left text-sm font-semibold hover:bg-accent hover:text-[#111] disabled:opacity-60">
                  + Create “{typed}”
                </button>
              </li>
            )}
            {filtered.map((i) => {
              const on = value.includes(i.id);
              return (
                <li key={i.id} role="option" aria-selected={on}>
                  <button type="button" onClick={() => toggle(i.id)} className={`flex min-h-9 w-full items-center gap-2 px-2 text-left text-sm hover:bg-accent hover:text-[#111] ${on ? "font-semibold" : ""}`}>
                    <span className={`flex size-4 shrink-0 items-center justify-center border border-ink ${on ? "bg-accent text-[#111]" : ""}`}>{on && <Check size={12} />}</span>
                    <Badge n={i.name} />
                    <span className="truncate">{i.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
