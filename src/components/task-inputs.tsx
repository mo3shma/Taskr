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
