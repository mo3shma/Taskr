import { desc } from "drizzle-orm";
import { db } from "@/db";
import { invites, user } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { createInvite, removeNotionImport, runNotionImport } from "./actions";
import { ImportPanel } from "@/components/import-panel";

export const maxDuration = 60;

export default async function AdminPage() {
  await requireAdmin();
  const [users, pending] = await Promise.all([
    db.select().from(user).orderBy(user.createdAt),
    db.select().from(invites).orderBy(desc(invites.createdAt)),
  ]);
  const field = "min-h-12 border-2 border-ink bg-card px-3";

  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-3xl font-bold">Users and invites</h1>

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

      <ImportPanel configured={!!process.env.NOTION_TOKEN} run={runNotionImport} remove={removeNotionImport} />

      <section className="brut-card p-4">
        <h2 className="mb-3 text-xl font-bold">Members ({users.length})</h2>
        <ul className="grid gap-2">
          {users.map((u) => (
            <li key={u.id} className="flex justify-between gap-3 border-b border-ink/30 pb-2 text-sm">
              <span className="font-bold">{u.name}</span>
              <span className="font-mono text-muted">{u.id.startsWith("ph_") ? "not signed up yet (imported)" : `${u.email} · ${u.role}`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-xl font-bold">Invites</h2>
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
