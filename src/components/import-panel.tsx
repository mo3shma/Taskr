"use client";

import { useState, useTransition } from "react";

type R = { ok: boolean; text: string };

type Step = { ok: true; processed: number; remaining: number; bodies: number; comments: number; projectLinks: number; fileLinks: number; commentsDenied: boolean; errors: string[] } | { ok: false; error: string };

export function ImportPanel({ configured, run, remove, sync }: { configured: boolean; run: () => Promise<R>; remove: () => Promise<R>; sync: (reset: boolean) => Promise<Step> }) {
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  async function runSync() {
    setSyncing(true);
    let reset = true;
    const tot = { done: 0, bodies: 0, comments: 0, projects: 0, files: 0, denied: false, errors: 0 };
    try {
      for (;;) {
        const r = await sync(reset);
        reset = false;
        if (!r.ok) { setSyncMsg(`Stopped: ${r.error}. Run again to continue.`); return; }
        tot.done += r.processed; tot.bodies += r.bodies; tot.comments += r.comments; tot.projects += r.projectLinks; tot.files += r.fileLinks;
        tot.denied ||= r.commentsDenied; tot.errors += r.errors.length;
        setSyncMsg(`Syncing… ${tot.done} done, ${r.remaining} left`);
        if (r.remaining === 0 || r.processed === 0) {
          setSyncMsg(`Done: ${tot.done} tasks checked. Page text added to ${tot.bodies}, ${tot.comments} comments, ${tot.projects} tasks linked to a project, ${tot.files} file-link notes.` +
            (tot.projects === 0 ? " No project links came through: share the Notion Projects database with the integration and run again." : "") +
            (tot.denied ? " Comments were refused: enable Read comments on the integration and run again." : "") +
            (tot.errors ? ` ${tot.errors} pages had errors.` : ""));
          return;
        }
      }
    } catch (e) {
      setSyncMsg(`Stopped: ${e instanceof Error ? e.message : "error"}. Run again to continue.`);
    } finally { setSyncing(false); }
  }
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
        <button disabled={!configured || pending || syncing} onClick={runSync} className="brut-btn disabled:opacity-50">
          {syncing ? "Syncing…" : "Sync page text, comments & projects"}
        </button>
        <button
          disabled={pending}
          onClick={() => { if (confirm("Remove all tasks that were imported from Notion?")) start(async () => setMsg(await remove())); }}
          className="brut-btn disabled:opacity-50"
          style={{ background: "#ff5c5c", color: "#111" }}
        >
          Remove imported tasks
        </button>
      </div>
      {syncMsg && <p className="font-mono text-sm">{syncMsg}</p>}
      {msg && <p className="font-mono text-sm" style={msg.ok ? undefined : { color: "#c00" }}>{msg.text}</p>}
    </section>
  );
}
