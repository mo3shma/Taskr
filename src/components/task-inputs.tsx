"use client";

import { useLayoutEffect, useRef, useState } from "react";

export type PillOption = { value: string; label: string; color?: string };

/** A select that looks like a Notion tag: the closed state is a colored pill. */
export function PillSelect({
  name, defaultValue, options, disabled = false, emptyLabel,
}: { name: string; defaultValue: string; options: PillOption[]; disabled?: boolean; emptyLabel?: string }) {
  const [v, setV] = useState(defaultValue);
  const cur = options.find((o) => o.value === v);
  return (
    <select
      name={name} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} aria-label={name}
      className="field-sizing-content max-w-full cursor-pointer appearance-none rounded px-2 py-0.5 text-sm font-medium text-[#111] disabled:cursor-default"
      style={{ background: cur?.color ?? "var(--accent)", color: cur?.color ? "#111" : "var(--muted)" }}
    >
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export type CreatedOption = { value: string; label: string; color?: string };

/** A select that can also create a new choice in place (section, project). */
export function CreatableSelect({
  name, defaultValue, options, disabled = false, emptyLabel, onCreate, createLabel = "+ New…", pill = false, className = "",
}: {
  name: string; defaultValue: string; options: PillOption[]; disabled?: boolean; emptyLabel?: string;
  onCreate: (name: string) => Promise<CreatedOption | null>; createLabel?: string; pill?: boolean; className?: string;
}) {
  const [v, setV] = useState(defaultValue);
  const [opts, setOpts] = useState(options);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLSelectElement>(null);
  const cur = opts.find((o) => o.value === v);

  async function submit() {
    const n = text.trim();
    if (!n || busy) { if (!n) setAdding(false); return; }
    setBusy(true);
    try {
      const c = await onCreate(n);
      if (c) {
        setOpts((o) => (o.some((x) => x.value === c.value) ? o : [...o, { value: c.value, label: c.label, color: c.color }]));
        setV(c.value);
        setAdding(false); setText("");
        setTimeout(() => ref.current?.dispatchEvent(new CustomEvent("autosave", { bubbles: true })), 0);
      }
    } finally { setBusy(false); }
  }

  if (adding && !disabled) {
    return (
      <span className="flex items-center gap-1">
        <input
          autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="New name, then Enter"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } if (e.key === "Escape") setAdding(false); }}
          className="min-h-8 w-52 max-w-full rounded border border-ink bg-card px-2 text-sm"
        />
        <button type="button" disabled={busy} onClick={() => void submit()} className="rounded px-2 text-sm font-semibold hover:bg-accent">Add</button>
        <button type="button" onClick={() => setAdding(false)} className="rounded px-1 text-sm text-muted hover:bg-accent">Cancel</button>
      </span>
    );
  }
  return (
    <select
      ref={ref} name={name} value={v} disabled={disabled} aria-label={name}
      onChange={(e) => { if (e.target.value === "__new__") { setAdding(true); return; } setV(e.target.value); }}
      className={pill
        ? "field-sizing-content max-w-full cursor-pointer appearance-none rounded px-2 py-0.5 text-sm font-medium text-[#111] disabled:cursor-default"
        : `min-h-8 !w-auto max-w-full rounded border border-transparent bg-transparent px-1.5 text-sm font-medium hover:bg-accent focus:bg-accent disabled:opacity-100 ${className}`}
      style={pill ? { background: cur?.color ?? "var(--accent)", color: cur?.color ? "#111" : "var(--muted)" } : undefined}
    >
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      {!disabled && <option value="__new__">{createLabel}</option>}
    </select>
  );
}

/** Big borderless page title that grows with its content. */
export function TitleInput({ defaultValue, disabled, autoFocus }: { defaultValue: string; disabled?: boolean; autoFocus?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } };
  useLayoutEffect(fit, []);
  return (
    <textarea
      ref={ref} name="title" rows={1} required defaultValue={defaultValue} disabled={disabled} autoFocus={autoFocus} placeholder="Untitled"
      onInput={fit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
      className="block w-full resize-none overflow-hidden bg-transparent text-3xl font-bold leading-tight outline-none placeholder:text-muted sm:text-4xl"
      style={{ border: "none" }}
    />
  );
}
