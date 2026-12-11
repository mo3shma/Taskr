"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Trophy, Target, Info, Sparkles } from "lucide-react";
import type { AiRead, AiResult, Callout } from "@/app/(app)/insights/actions";

const TONE = {
  risk: { color: "#e5484d", Icon: AlertTriangle }, win: { color: "#2fbf71", Icon: Trophy },
  focus: { color: "#f5a524", Icon: Target }, info: { color: "#4f8fe8", Icon: Info },
} as const;

function CalloutCard({ c }: { c: Callout }) {
  const { color, Icon } = TONE[c.tone];
  return (
    <li className="brut-flat flex gap-2 p-2" style={{ borderLeft: `6px solid ${color}` }}>
      <Icon size={18} className="mt-0.5 shrink-0" style={{ color }} aria-hidden />
      <div className="min-w-0 text-sm"><div className="font-bold leading-tight">{c.title}</div><div className="text-xs text-muted">{c.text}</div></div>
    </li>
  );
}

export function AiPanel({ enabled, read, ask, initial, initialAt }: { enabled: boolean; read: () => Promise<AiRead>; ask: (q: string) => Promise<AiResult>; initial?: AiRead | null; initialAt?: string | null }) {
  const [res, setRes] = useState<AiRead | null>(initial ?? null);
  const [at, setAt] = useState<string | null>(initialAt ?? null);
  const [answer, setAnswer] = useState<AiResult | null>(null);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  return (
    <section className="brut-card grid content-start gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={18} /> AI read</h2>
        <button disabled={!enabled || pending} onClick={() => start(async () => { setRes(await read()); setAt(new Date().toISOString()); })} className="brut-btn disabled:opacity-50">{pending ? "Thinking…" : res ? "Refresh" : "Generate"}</button>
      </div>
      {!enabled && <p className="font-mono text-xs">AI is off: set GEMINI_API_KEY.</p>}
      {!res && enabled && !pending && <p className="text-xs text-muted">Short callouts about risks, wins and focus, based on the numbers on this page.</p>}
      {res && !res.ok && <p className="text-sm text-red-600">{res.error}</p>}
      {res?.ok && (
        <>
          {at && <p className="text-[11px] text-muted">Updated {at.slice(0, 16).replace("T", " ")} UTC (refreshed daily)</p>}
          {res.headline && <p className="text-base font-bold leading-snug">{res.headline}</p>}
          <ul className="grid gap-2">{(res.callouts ?? []).map((c, i) => <CalloutCard key={i} c={c} />)}</ul>
        </>
      )}
      <form onSubmit={(e) => { e.preventDefault(); start(async () => setAnswer(await ask(q))); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask: who is overloaded?" className="min-h-10 min-w-0 flex-1 border-2 border-ink bg-card px-3 text-sm" />
        <button disabled={!enabled || pending} className="brut-flat px-3 text-sm font-semibold disabled:opacity-50">Ask</button>
      </form>
      {answer && !pending && <div className="whitespace-pre-wrap border border-ink/40 p-2 text-sm" style={answer.ok ? undefined : { borderColor: "#e5484d" }}>{answer.text}</div>}
    </section>
  );
}
