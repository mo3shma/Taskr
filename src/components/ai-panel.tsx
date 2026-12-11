"use client";

import { useState, useTransition } from "react";
import type { AiResult } from "@/app/(app)/insights/actions";

export function AiPanel({
  enabled, weekly, risks, ask,
}: {
  enabled: boolean;
  weekly: () => Promise<AiResult>;
  risks: () => Promise<AiResult>;
  ask: (q: string) => Promise<AiResult>;
}) {
  const [out, setOut] = useState<{ title: string; text: string; ok: boolean } | null>(null);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const run = (title: string, fn: () => Promise<AiResult>) => start(async () => setOut({ title, ...(await fn()) }));
  return (
    <div className="grid gap-4">
      {!enabled && <p className="brut-card p-3 font-mono text-sm">AI is off: set GEMINI_API_KEY in the environment to enable it.</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={!enabled || pending} onClick={() => run("Weekly summary", weekly)} className="brut-btn disabled:opacity-50">Weekly summary</button>
        <button disabled={!enabled || pending} onClick={() => run("Risk flags", risks)} className="brut-btn disabled:opacity-50">Risk flags</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run("Answer", () => ask(q)); }} className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask in plain words: who is overloaded? what is late in Tech Issues?" className="min-h-10 flex-1 border-2 border-ink bg-card px-3" />
        <button disabled={!enabled || pending} className="brut-btn disabled:opacity-50">Ask</button>
      </form>
      {pending && <p className="font-mono text-sm">Thinking…</p>}
      {out && !pending && (
        <div className="brut-card p-4" style={out.ok ? undefined : { borderColor: "#ff5c5c" }}>
          <div className="mb-2 font-mono text-xs uppercase text-muted">{out.title}</div>
          <div className="whitespace-pre-wrap text-sm leading-relaxed">{out.text}</div>
        </div>
      )}
    </div>
  );
}
