"use client";

import { useState, useTransition } from "react";
import { createResetLink } from "@/app/(app)/admin/actions";

export function ResetLinkButton({ userId }: { userId: string }) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-1">
      <button type="button" disabled={pending} className="w-fit text-xs underline"
        onClick={() => start(async () => { const r = await createResetLink(userId); if (r.ok && r.path) { setUrl(location.origin + r.path); setErr(""); } else setErr(r.error ?? "Failed"); })}>
        Create reset link
      </button>
      {url && (
        <div className="flex gap-2">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded border border-ink/30 bg-card px-2 py-1 font-mono text-xs" />
          <button type="button" className="text-xs underline" onClick={() => { navigator.clipboard?.writeText(url); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button>
        </div>
      )}
      {url && <span className="text-xs text-muted">One-time link, valid 24 hours. Send it on Teams or WhatsApp.</span>}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
