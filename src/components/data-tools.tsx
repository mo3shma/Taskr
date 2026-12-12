"use client";

import { useState, useTransition } from "react";

type Res = { ok: boolean; text: string };

export function DataTools({ wipe, sim, wipeSim, days }: { wipe: (fd: FormData) => Promise<Res>; sim: (a: number, b: number) => Promise<Res>; wipeSim: () => Promise<Res>; days: number }) {
  const [log, setLog] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const add = (t: string) => setLog((l) => [...l, t]);
  return (
    <div className="grid gap-4">
      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">1. Backup</h2>
        <p className="text-sm text-muted">Download everything first (tasks, sub-tasks, comments, links, people, activity, roadmap).</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/admin/backup" className="brut-btn w-fit">Download backup (JSON)</a>
      </section>
      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">2. Delete all tasks</h2>
        <p className="text-sm text-muted">Removes every task, comment and roadmap item. Keeps sections, board order, automations and users. Cannot be undone.</p>
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => add((await wipe(fd)).text)); }} className="flex flex-wrap gap-2">
          <input name="confirm" placeholder="Type DELETE ALL TASKS" className="min-h-10 min-w-0 flex-1 border-2 border-ink bg-card px-3 text-sm" />
          <button disabled={busy} className="brut-btn" style={{ background: "#ff5c5c", color: "#111" }}>Delete all tasks</button>
        </form>
      </section>
      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">3. Simulate one year</h2>
        <p className="text-sm text-muted">About 500 tasks a month with sub-tasks and comments, weekly team meetings that close, reopen and move tasks. Uses your real automation. All of it is tagged Sim and can be removed below. Takes a few minutes: keep this page open.</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} className="brut-btn" onClick={() => start(async () => {
            const step = 5;
            for (let d = 0; d < days; d += step) { const r = await sim(d, d + step); add(r.text); if (!r.ok) break; }
            add("Simulation finished.");
          })}>{busy ? "Running…" : "Run simulation"}</button>
          <button disabled={busy} className="brut-flat px-3 text-sm font-semibold" onClick={() => start(async () => add((await wipeSim()).text))}>Remove simulation data</button>
        </div>
      </section>
      {log.length > 0 && <pre className="brut-card whitespace-pre-wrap p-3 text-xs">{log.join("\n")}</pre>}
    </div>
  );
}
