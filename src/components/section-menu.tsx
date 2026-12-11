"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { deleteSection, updateSection } from "@/app/(app)/board/actions";
import type { ColumnDef } from "@/lib/tasks";

const SWATCHES = ["#f3c9a5", "#bcd6ea", "#eebfd3", "#d9c3a6", "#d9c8ef", "#efe0a0", "#bfe3c8", "#b5e0da", "#e5e5e5", "#f2b8b5"];

/** Rename, recolour or delete a section. Deleting asks where its tasks should go. */
export function SectionMenu({ section, others, count }: { section: ColumnDef; others: ColumnDef[]; count: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(section.label);
  const [color, setColor] = useState(section.color);
  const [confirming, setConfirming] = useState(false);
  const [dest, setDest] = useState<string>("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const r = await updateSection(section.value, { name, color });
      if (r.ok) { setOpen(false); router.refresh(); } else setErr(r.error ?? "Could not save");
    });
  const remove = () =>
    start(async () => {
      const r = await deleteSection(section.value, dest || null);
      if (r.ok) { setOpen(false); router.refresh(); } else setErr(r.error ?? "Could not delete");
    });

  return (
    <div className="relative">
      <button type="button" aria-label={`Edit the ${section.label} section`} title="Rename, colour or delete" onClick={() => setOpen((o) => !o)}
        className="flex size-6 items-center justify-center rounded text-[#111]/60 hover:bg-black/10">
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-7 z-30 grid w-64 gap-2 rounded-lg border border-ink/20 bg-card p-3 text-sm shadow-xl">
          {!confirming ? (
            <>
              <label className="grid gap-1 text-xs font-bold">Name
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="min-h-9 rounded-md border border-ink/30 bg-card px-2 text-sm font-normal" />
              </label>
              <div className="grid gap-1 text-xs font-bold">Colour
                <div className="flex flex-wrap items-center gap-1.5">
                  {SWATCHES.map((c) => (
                    <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setColor(c)}
                      className={`size-6 rounded-full border ${color.toLowerCase() === c ? "ring-2 ring-ink" : "border-ink/20"}`} style={{ background: c }} />
                  ))}
                  <input type="color" aria-label="Custom colour" value={color} onChange={(e) => setColor(e.target.value)} className="size-6 cursor-pointer rounded border-0 bg-transparent p-0" />
                </div>
              </div>
              {err && <p className="text-xs text-red-600">{err}</p>}
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  <button type="button" disabled={pending || !name.trim()} onClick={save} className="brut-btn !min-h-8 !px-3 !py-0 text-sm">Save</button>
                  <button type="button" onClick={() => setOpen(false)} className="px-2 text-muted">Cancel</button>
                </div>
                <button type="button" onClick={() => setConfirming(true)} className="text-red-600 hover:underline">Delete…</button>
              </div>
            </>
          ) : (
            <>
              <p className="font-medium">Delete “{section.label}”?</p>
              <label className="grid gap-1 text-xs font-bold">
                {count > 0 ? `Move its ${count} task${count === 1 ? "" : "s"} to` : "Tasks in it (none) go to"}
                <select value={dest} onChange={(e) => setDest(e.target.value)} className="min-h-9 rounded-md border border-ink/30 bg-card px-2 text-sm font-normal">
                  <option value="">No section</option>
                  {others.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              {err && <p className="text-xs text-red-600">{err}</p>}
              <div className="flex gap-2">
                <button type="button" disabled={pending} onClick={remove} className="rounded-md bg-red-600 px-3 py-1 text-sm font-medium text-white">Delete section</button>
                <button type="button" onClick={() => setConfirming(false)} className="px-2 text-muted">Back</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
