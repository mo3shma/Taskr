import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { invites, user } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { getAllowedDomains } from "@/lib/domains";
import { ResetLinkButton } from "@/components/reset-link-button";
import { createInvite, saveAllowedDomains, mergePlaceholderInto, removeNotionImport, renamePlaceholder, runNotionImport, syncNotionStep } from "./actions";
import { ImportPanel } from "@/components/import-panel";

export const maxDuration = 60;

export default async function AdminPage() {
  await requireAdmin();
  const [users, pending, counts] = await Promise.all([
    db.select().from(user).orderBy(user.createdAt),
    db.select().from(invites).orderBy(desc(invites.createdAt)),
    db.execute(sql`select user_id, count(*)::int n from task_assignees group by user_id`),
  ]);
  const countRows = ((counts as unknown as { rows?: { user_id: string; n: number }[] }).rows ?? (counts as unknown as { user_id: string; n: number }[]));
  const taskCount = new Map(countRows.map((r) => [r.user_id, r.n]));
  const real = users.filter((u) => !u.id.startsWith("ph_"));
  const imported = users.filter((u) => u.id.startsWith("ph_"));
  const field = "min-h-10 border-2 border-ink bg-card px-3";
  const domains = await getAllowedDomains();

  return (
    <div className="grid max-w-3xl gap-4">
      <h1 className="text-2xl font-bold">Users and invites</h1>

      <form action={createInvite} className="brut-card flex flex-wrap items-end gap-3 p-4">
        <label className="grid flex-1 gap-1 text-sm font-bold">
          Email
          <input name="email" type="email" required className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Role
          <select name="role" className={field} defaultValue="member">
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button className="brut-btn">Invite</button>
      </form>

      <form action={saveAllowedDomains} className="brut-card grid gap-2 p-4">
        <label className="grid gap-1 text-sm font-bold">
          Allowed work-email domains
          <input name="domains" defaultValue={domains.join(", ")} placeholder="arpuplus.com" className={field} />
        </label>
        <p className="text-xs text-muted">Only these domains can be invited or sign up (separate several with commas). Leave empty to allow any invited email.</p>
        <button className="brut-btn w-fit">Save domains</button>
      </form>

      <Link href="/admin/data" className="brut-flat w-fit px-3 py-2 text-sm font-semibold">Data tools: backup, delete all tasks, simulate</Link>

      <ImportPanel configured={!!process.env.NOTION_TOKEN} run={runNotionImport} remove={removeNotionImport} sync={syncNotionStep} />

      {imported.length > 0 && (
        <section className="brut-card p-4">
          <h2 className="mb-1 text-lg font-bold">Imported people ({imported.length})</h2>
          <p className="mb-3 text-xs text-muted">From Notion, not signed up yet. Rename them, or merge one into a real account so their tasks move there.</p>
          <ul className="grid gap-3">
            {imported.map((u) => (
              <li key={u.id} className="grid gap-2 border border-ink/40 p-2 text-sm">
                <div className="font-mono text-xs text-muted">{taskCount.get(u.id) ?? 0} tasks</div>
                <form action={renamePlaceholder} className="flex gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <input name="name" defaultValue={u.name} className="min-h-9 min-w-0 flex-1 border-2 border-ink bg-card px-2 text-sm" />
                  <button className="brut-btn">Rename</button>
                </form>
                <form action={mergePlaceholderInto} className="flex gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <select name="into" defaultValue={real.find((r) => r.name.toLowerCase() === u.name.toLowerCase())?.id ?? ""} required className="min-h-9 min-w-0 flex-1 border-2 border-ink bg-card px-2 text-sm">
                    <option value="" disabled>Merge into…</option>
                    {real.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.email})</option>)}
                  </select>
                  <button className="brut-btn">Merge</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="brut-card p-4">
        <h2 className="mb-3 text-lg font-bold">Members ({real.length})</h2>
        <ul className="grid gap-2">
          {real.map((u) => (
            <li key={u.id} className="grid gap-1 border-b border-ink/30 pb-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="font-bold">{u.name}</span>
                <span className="font-mono text-muted">{`${u.email} · ${u.role}`}</span>
              </div>
              <ResetLinkButton userId={u.id} />
            </li>
          ))}
        </ul>
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-lg font-bold">Invites</h2>
        {pending.length === 0 && <p className="font-mono text-sm text-muted">No invites yet.</p>}
        <ul className="grid gap-2">
          {pending.map((i) => (
            <li key={i.token} className="flex flex-wrap justify-between gap-2 text-sm">
              <span className="font-mono">{i.email} · {i.role}</span>
              <span className="font-mono text-muted">
                {i.usedAt ? "accepted" : i.expiresAt < new Date() ? "expired" : `send them to /register?email=${encodeURIComponent(i.email)}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
