"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { redeemResetLink } from "@/app/(auth)/reset/actions";

export function ResetForm({ token }: { token: string }) {
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p className="mt-3 text-sm">Password changed. <Link className="font-bold underline" href="/login">Sign in</Link></p>;
  const field = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm";
  return (
    <form className="mt-4 grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      if (f.get("a") !== f.get("b")) return setErr("The two passwords do not match.");
      start(async () => { const r = await redeemResetLink(token, String(f.get("a"))); if (r.ok) setDone(true); else setErr(r.error ?? "Failed"); });
    }}>
      <input name="a" type="password" required minLength={10} placeholder="New password (10+ characters)" autoComplete="new-password" className={field} />
      <input name="b" type="password" required minLength={10} placeholder="New password again" autoComplete="new-password" className={field} />
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <button disabled={pending} className="brut-btn">{pending ? "Saving…" : "Save password"}</button>
    </form>
  );
}
