"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBoard, previewOpenTasks } from "@/app/(app)/boards/actions";
import type { BoardOpt } from "./board-switcher";

type Sec = { key: string; name: string; count: number };

/** "New board" wizard: any name, optionally bring over open tasks from another board (copy or move). */
export function NewBoardDialog({ boards, currentId, onClose }: { boards: BoardOpt[]; currentId: string; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [bring, setBring] = useState(false);
  const [source, setSource] = useState(currentId);
  const [mode, setMode] = useState<"copy" | "move">("copy");
  const [secs, setSecs] = useState<Sec[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const src = boards.find((b) => b.id === source);

  useEffect(() => {
    if (!bring) return;
    let live = true;
    previewOpenTasks(source).then((r) => {
      if (!live) return;
      setSecs(r);
      setPicked(new Set(r.filter((s) => s.count > 0 && !/closed|hold|done/i.test(s.name)).map((s) => s.key)));
    });
    return () => { live = false; };
  }, [bring, source]);

  const eff = src?.readOnly ? "copy" : mode;

  const total = secs.filter((s) => picked.has(s.key)).reduce((n, s) => n + s.count, 0);
  const submit = () =>
    start(async () => {
      setErr("");
      const r = await createBoard({ name, baseBoardId: bring ? source : currentId, carry: bring ? eff : "none", sections: bring ? [...picked] : [] });
      if (r.ok) { onClose(); router.refresh(); } else setErr(r.error ?? "Could not create the board");
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label="New board" onClick={(e) => e.stopPropagation()} className="grid max-h-[90vh] w-full max-w-md gap-3 overflow-auto rounded-xl border border-ink/20 bg-card p-5 shadow-2xl">
        <h2 className="text-lg font-bold">New board</h2>
        <label className="grid gap-1 text-xs font-bold">Name
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Subscription 2027" className="min-h-10 rounded-md border border-ink/30 bg-card px-2 text-sm font-normal" />
        </label>
        <p className="text-xs text-muted">Sections, automation rules and active projects are copied from {bring ? "the board you pick below" : "the board you are on"}.</p>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} /> Bring over open tasks from another board
        </label>
        {bring && (
          <div className="grid gap-3 rounded-lg border border-ink/15 p-3">
            <label className="grid gap-1 text-xs font-bold">From board
              <select value={source} onChange={(e) => setSource(e.target.value)} className="min-h-9 rounded-md border border-ink/30 bg-card px-2 text-sm font-normal">
                {boards.map((b) => <option key={b.id} value={b.id}>{b.name}{b.readOnly ? " (read only)" : ""}</option>)}
              </select>
            </label>
            <div className="grid gap-1 text-sm">
              <label className="flex items-center gap-2"><input type="radio" checked={eff === "copy"} onChange={() => setMode("copy")} /> Copy (the old board keeps its tasks)</label>
              <label className={`flex items-center gap-2 ${src?.readOnly ? "opacity-50" : ""}`}><input type="radio" disabled={src?.readOnly} checked={eff === "move"} onChange={() => setMode("move")} /> Move (they leave the old board)</label>
            </div>
            <div className="grid gap-1 text-sm">
              <span className="text-xs font-bold">Open tasks in these sections</span>
              {secs.length === 0 && <span className="text-muted">Loading…</span>}
              {secs.map((s) => (
                <label key={s.key} className="flex items-center gap-2">
                  <input type="checkbox" checked={picked.has(s.key)} disabled={s.count === 0}
                    onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(s.key); else n.delete(s.key); return n; })} />
                  {s.name} <span className="text-muted">({s.count})</span>
                </label>
              ))}
              {secs.length > 0 && <span className="text-xs text-muted">{total} task{total === 1 ? "" : "s"} will be {eff === "copy" ? "copied" : "moved"}, with their sub-tasks.</span>}
            </div>
          </div>
        )}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={pending || !name.trim()} onClick={submit} className="brut-btn !min-h-9 !px-4 !py-0 text-sm">{pending ? "Creating…" : "Create board"}</button>
          <button type="button" onClick={onClose} className="px-2 text-sm text-muted">Cancel</button>
        </div>
      </div>
    </div>
  );
}
