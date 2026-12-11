"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AuthForm({
  mode, email: presetEmail = "",
}: { mode: "login" | "register"; email?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const register = mode === "register";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    const res = register
      ? await authClient.signUp.email({ email, password, name: String(f.get("name")), callbackURL: "/board" })
      : await authClient.signIn.email({ email, password, callbackURL: "/board" });
    setBusy(false);
    if (res.error) setError(res.error.message ?? "Something went wrong");
    else router.push("/board");
  }

  const [forgot, setForgot] = useState(false);

  const field = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm";

  return (
    <div className="brut-card w-full max-w-md p-4">
      <h1 className="text-2xl font-bold">{register ? "Create account" : "Sign in"}</h1>
      <p className="mt-1 font-mono text-sm text-muted">
        {register ? "Use your work email, the one you were invited with." : "Welcome back to Taskr."}
      </p>

      <form onSubmit={onSubmit} className="mt-6 grid gap-3">
        {register && (
          <label className="grid gap-1 text-sm font-bold">
            Name
            <input name="name" required autoComplete="name" className={field} />
          </label>
        )}
        <label className="grid gap-1 text-sm font-bold">
          Email
          <input name="email" type="email" required defaultValue={presetEmail} autoComplete="email" className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Password
          <input
            name="password" type="password" required minLength={register ? 10 : undefined}
            autoComplete={register ? "new-password" : "current-password"} className={field}
          />
        </label>
        {error && <p role="alert" className="border-2 border-ink bg-pink p-2 text-sm font-bold text-[#111]">{error}</p>}
        {!register && (
          <p className="text-sm">
            <button type="button" onClick={() => setForgot((f) => !f)} className="underline">Forgot password?</button>
            {forgot && <span className="mt-1 block rounded-md bg-accent/40 p-2">Ask your admin for a reset link. They will send it to you on Teams or WhatsApp.</span>}
          </p>
        )}
        <button className="brut-btn" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
      </form>

      <p className="mt-5 text-sm">
        {register ? (
          <>Already have an account? <Link className="font-bold underline" href="/login">Sign in</Link></>
        ) : (
          <>Have an invite? <Link className="font-bold underline" href="/register">Create account</Link></>
        )}
      </p>
    </div>
  );
}
