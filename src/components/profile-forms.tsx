"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeEmail, changePassword, updateName } from "@/app/(app)/profile/actions";

const field = "min-h-10 w-full rounded-md border border-ink/30 bg-card px-3 text-sm";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="brut-card grid gap-3 p-4"><h2 className="text-lg font-bold">{title}</h2>{children}</section>;
}

function useForm(run: (f: FormData) => Promise<{ ok: boolean; error?: string }>, okText: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    start(async () => {
      const r = await run(f);
      setMsg({ ok: r.ok, text: r.ok ? okText : r.error ?? "Something went wrong" });
      if (r.ok) { form.reset(); router.refresh(); }
    });
  };
  return { submit, msg, pending };
}

const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m ? <p role="status" className={`text-sm ${m.ok ? "text-green-700" : "text-red-600"}`}>{m.text}</p> : null);

export function ProfileForms({ name, email, domains }: { name: string; email: string; domains: string[] }) {
  const n = useForm((f) => updateName(String(f.get("name"))), "Name saved.");
  const e = useForm((f) => changeEmail(String(f.get("email")), String(f.get("password"))), "Email changed. Use it the next time you sign in.");
  const p = useForm(async (f) => {
    if (f.get("new") !== f.get("again")) return { ok: false, error: "The two new passwords do not match." };
    return changePassword(String(f.get("current")), String(f.get("new")));
  }, "Password changed.");
  return (
    <div className="grid max-w-md gap-4">
      <Card title="Name">
        <form onSubmit={n.submit} className="grid gap-2">
          <input name="name" defaultValue={name} required maxLength={80} className={field} />
          <button disabled={n.pending} className="brut-btn w-fit">Save name</button><Msg m={n.msg} />
        </form>
      </Card>
      <Card title="Email">
        <p className="text-sm text-muted">Signed in as <b className="text-ink">{email}</b>.{domains.length > 0 && <> Work email only ({domains.map((d) => "@" + d).join(", ")}).</>}</p>
        <form onSubmit={e.submit} className="grid gap-2">
          <input name="email" type="email" required placeholder="new work email" autoComplete="email" className={field} />
          <input name="password" type="password" required placeholder="current password" autoComplete="current-password" className={field} />
          <button disabled={e.pending} className="brut-btn w-fit">Change email</button><Msg m={e.msg} />
        </form>
      </Card>
      <Card title="Change password">
        <form onSubmit={p.submit} className="grid gap-2">
          <input name="current" type="password" required placeholder="current password" autoComplete="current-password" className={field} />
          <input name="new" type="password" required minLength={10} placeholder="new password (10+ characters)" autoComplete="new-password" className={field} />
          <input name="again" type="password" required minLength={10} placeholder="new password again" autoComplete="new-password" className={field} />
          <button disabled={p.pending} className="brut-btn w-fit">Change password</button><Msg m={p.msg} />
        </form>
      </Card>
    </div>
  );
}
