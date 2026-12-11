import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import { tasks, activity, user } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { PRIORITIES, SECTIONS, STATUSES } from "@/lib/tasks";
import { deleteTask, updateTask } from "../actions";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) notFound();
  const log = await db
    .select({ action: activity.action, at: activity.createdAt, who: user.name, diff: activity.diff })
    .from(activity)
    .leftJoin(user, eq(user.id, activity.userId))
    .where(eq(activity.taskId, id))
    .orderBy(desc(activity.createdAt))
    .limit(30);
  const readOnly = (me as { role?: string }).role === "viewer";
  const field = "min-h-12 w-full border-2 border-ink bg-card px-3 text-base disabled:opacity-70";

  return (
    <div className="grid max-w-3xl gap-6">
      <Link href="/board" className="inline-flex min-h-12 items-center gap-2 font-bold">
        <ArrowLeft size={20} /> Back to board
      </Link>

      <form action={updateTask} className="brut-card grid gap-4 p-4 md:p-6">
        <input type="hidden" name="id" value={task.id} />
        <label className="grid gap-1 text-sm font-bold">
          Title
          <input name="title" defaultValue={task.title} required disabled={readOnly} className={`${field} text-xl font-bold`} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">
            Section
            <select name="section" defaultValue={task.section} disabled={readOnly} className={field}>
              {SECTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Completed?
            <select name="status" defaultValue={task.status} disabled={readOnly} className={field}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Priority
            <select name="priority" defaultValue={task.priority} disabled={readOnly} className={field}>
              {PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Due
            <input name="dueEnd" type="date" defaultValue={task.dueEnd ?? ""} disabled={readOnly} className={field} />
          </label>
        </div>
        <label className="grid gap-1 text-sm font-bold">
          Description (markdown)
          <textarea name="description" rows={8} defaultValue={task.description ?? ""} disabled={readOnly} className={`${field} py-2 font-mono text-sm`} />
        </label>
        {!readOnly && (
          <div className="flex flex-wrap gap-3">
            <button className="brut-btn">Save</button>
            <button formAction={deleteTask} className="brut-btn !bg-pink" formNoValidate>Delete</button>
          </div>
        )}
      </form>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-xl font-bold">Activity</h2>
        <ul className="grid gap-2 font-mono text-sm">
          {log.map((l, i) => (
            <li key={i}>
              {l.who ?? "Someone"} {l.action} · <span className="text-muted">{l.at.toISOString().slice(0, 16).replace("T", " ")}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
