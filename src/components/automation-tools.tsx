"use client";

import { useState, useTransition } from "react";

const field = "min-h-9 min-w-0 border-2 border-ink bg-card px-2 text-sm";

export function DryRun({ id, tasks, test }: { id: string; tasks: { id: string; title: string }[]; test: (id: string, taskId: string) => Promise<{ text: string }> }) {
  const [taskId, setTaskId] = useState(tasks[0]?.id ?? "");
  const [out, setOut] = useState("");
  const [pending, start] = useTransition();
  if (!tasks.length) return null;
  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <select className={`${field} flex-1`} value={taskId} onChange={(e) => setTaskId(e.target.value)} aria-label="Task to test on">
          {tasks.map((t) => <option key={t.id} value={t.id}>{t.title.slice(0, 60)}</option>)}
        </select>
        <button type="button" className="brut-flat px-3 text-sm font-semibold" disabled={pending} onClick={() => start(async () => setOut((await test(id, taskId)).text))}>
          {pending ? "…" : "Test (dry run)"}
        </button>
      </div>
      {out && <pre className="whitespace-pre-wrap border border-ink/40 bg-card p-2 text-xs">{out}</pre>}
    </div>
  );
}

export function RunNow({ run }: { run: () => Promise<{ text: string }> }) {
  const [out, setOut] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      <button type="button" className="brut-flat min-h-9 px-3 text-sm font-semibold" disabled={pending} onClick={() => start(async () => setOut((await run()).text))}>
        {pending ? "Running…" : "Run daily checks now"}
      </button>
      {out && <span className="text-xs text-muted">{out}</span>}
    </span>
  );
}

export function SelfTest({ id, run, label }: { id: string; run: (id: string) => Promise<{ text: string }>; label: string }) {
  const [out, setOut] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <button type="button" className="brut-flat min-h-9 w-fit px-3 text-sm font-semibold" disabled={pending} onClick={() => start(async () => setOut((await run(id)).text))}>
        {pending ? "Testing…" : label}
      </button>
      {out && <pre className="whitespace-pre-wrap border border-ink/40 bg-card p-2 text-xs">{out}</pre>}
    </div>
  );
}
