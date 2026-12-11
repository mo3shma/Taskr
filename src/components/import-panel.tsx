"use client";

import { useState, useTransition } from "react";

type R = { ok: boolean; text: string };

export function ImportPanel({ configured, run, remove }: { configured: boolean; run: () => Promise<R>; remove: () => Promise<R> }) {
  const [msg, setMsg] = useState<R | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="brut-card grid gap-3 p-4">
      <h2 className="text-lg font-bold">Import from Notion</h2>
      <p className="text-sm text-muted">
        Copies tasks, sub-tasks, projects, assignees and options from the Notion Tasks database. Safe to run again: tasks already imported are skipped.
        Teammates who have no account yet become placeholder members and get their tasks when they sign up with the same email. No emails are sent.
      </p>
      {!configured && <p className="font-mono text-sm">Needs NOTION_TOKEN (internal integration shared with the Tasks database).</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={!configured || pending} onClick={() => start(async () => setMsg(await run()))} className="brut-btn disabled:opacity-50">
          {pending ? "Working…" : "Import now"}
        </button>
        <button
          disabled={pending}
          onClick={() => { if (confirm("Remove all tasks that were imported from Notion?")) start(async () => setMsg(await remove())); }}
          className="brut-btn disabled:opacity-50"
          style={{ background: "#ff5c5c" }}
        >
          Remove imported tasks
        </button>
      </div>
      {msg && <p className="font-mono text-sm" style={msg.ok ? undefined : { color: "#c00" }}>{msg.text}</p>}
    </section>
  );
}
