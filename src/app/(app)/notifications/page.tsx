import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { markAllRead } from "./actions";

export default async function NotificationsPage() {
  const u = await requireUser();
  const rows = await db.select().from(notifications).where(eq(notifications.userId, u.id)).orderBy(desc(notifications.createdAt)).limit(100);
  return (
    <div className="grid max-w-2xl gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <form action={markAllRead}><button className="brut-flat min-h-9 px-3 text-sm font-semibold">Mark all read</button></form>
      </div>
      <ul className="grid gap-2">
        {rows.map((n) => (
          <li key={n.id} className={`brut-flat p-3 text-sm ${n.readAt ? "opacity-60" : "border-l-8"}`}>
            <p className="whitespace-pre-wrap">{n.message}</p>
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>{n.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
              {n.taskId && <Link href={`/tasks/${n.taskId}`} className="underline">Open task</Link>}
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="brut-card p-4 text-sm">Nothing yet.</li>}
      </ul>
    </div>
  );
}
