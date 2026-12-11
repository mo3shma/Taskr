"use client";

import { useRef, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { suggestTaskFields } from "@/app/(app)/insights/actions";

type Opt = { id: string; name: string; kind: string };

function setSelect(form: HTMLFormElement, name: string, value?: string | null) {
  const el = form.elements.namedItem(name) as HTMLSelectElement | null;
  if (el && value && [...el.options].some((o) => o.value === value)) el.value = value;
}

export function AiFill({ options }: { options: Opt[] }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      const form = ref.current?.closest("form");
      if (!form) return;
      const title = (form.elements.namedItem("title") as HTMLInputElement).value;
      const description = (form.elements.namedItem("description") as HTMLTextAreaElement | null)?.value ?? "";
      const names: Record<string, string[]> = {};
      for (const o of options) (names[o.kind] ??= []).push(o.name);
      const r = await suggestTaskFields(title, description, names);
      if (!r.ok || !r.s) return setMsg(r.text ?? "No suggestion");
      const s = r.s;
      setSelect(form, "section", s.section);
      setSelect(form, "priority", s.priority);
      const wanted = new Set([...(s.labels ?? []), ...(s.regions ?? []), ...(s.weight ? [s.weight] : []), ...(s.tags ?? [])].map((x) => x.toLowerCase()));
      form.querySelectorAll<HTMLInputElement>('input[name="options"]').forEach((cb) => {
        const name = cb.nextElementSibling?.textContent?.trim().toLowerCase();
        if (name && wanted.has(name)) cb.checked = true;
      });
      setMsg("Filled from AI. Please review before saving.");
    });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button ref={ref} type="button" onClick={run} disabled={pending} className="brut-btn inline-flex items-center gap-2 disabled:opacity-50">
        <Sparkles size={16} /> {pending ? "Thinking…" : "Auto-fill with AI"}
      </button>
      {msg && <span className="font-mono text-xs">{msg}</span>}
    </div>
  );
}
