import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, ne } from "drizzle-orm";
import { ArrowLeft, X } from "lucide-react";
import { db } from "@/db";
import {
  activity, projects, taskAssignees, taskDependencies, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";
import { TaskForm } from "@/components/task-form";
import { requireUser } from "@/lib/session";
import { SECTIONS } from "@/lib/tasks";
import { addBlocker, addSubtask, deleteTask, removeBlocker, updateTask } from "../actions";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) notFound();

  const [people, options, projectList, links, assigned, subtasks, blockers, candidates, log] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select().from(taskOptions).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
    db.select({ id: taskOptionLinks.optionId }).from(taskOptionLinks).where(eq(taskOptionLinks.taskId, id)),
    db.select().from(taskAssignees).where(eq(taskAssignees.taskId, id)),
    db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(eq(tasks.parentId, id)).orderBy(asc(tasks.createdAt)),
    db
      .select({ id: tasks.id, title: tasks.title })
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.blockedById))
      .where(eq(taskDependencies.taskId, id)),
    db.select({ id: tasks.id, title: tasks.title }).from(tasks).where(ne(tasks.id, id)).orderBy(desc(tasks.createdAt)).limit(300),
    db
      .select({ action: activity.action, at: activity.createdAt, who: user.name })
      .from(activity)
      .leftJoin(user, eq(user.id, activity.userId))
      .where(eq(activity.taskId, id))
      .orderBy(desc(activity.createdAt))
      .limit(30),
  ]);

  const readOnly = (me as { role?: string }).role === "viewer";
  const field = "min-h-12 w-full border-2 border-ink bg-card px-3 text-base";
  const section = SECTIONS.find((s) => s.value === task.section);

  return (
    <div className="grid max-w-3xl gap-6">
      <Link href="/board" className="inline-flex min-h-12 items-center gap-2 font-bold">
        <ArrowLeft size={20} /> Back to board
      </Link>
      <p className="font-mono text-sm text-muted">{section?.label ?? "No section"}</p>

      <TaskForm
        action={updateTask}
        readOnly={readOnly}
        people={people}
        options={options}
        projects={projectList}
        values={{
          ...task,
          assignees: assigned.filter((a) => a.role === "assignee").map((a) => a.userId),
          collaborators: assigned.filter((a) => a.role === "collaborator").map((a) => a.userId),
          options: links.map((l) => l.id),
        }}
      >
        <button formAction={deleteTask} className="brut-btn !bg-pink" formNoValidate>Delete</button>
      </TaskForm>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-xl font-bold">Sub-tasks ({subtasks.length})</h2>
        <ul className="grid gap-2">
          {subtasks.map((s) => (
            <li key={s.id}>
              <Link href={`/tasks/${s.id}`} className="flex min-h-12 items-center gap-2 border-2 border-ink px-3 font-bold">
                <span className="font-mono text-xs">{s.status === "done" ? "[x]" : "[ ]"}</span> {s.title}
              </Link>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addSubtask} className="mt-3 flex gap-2">
            <input type="hidden" name="parentId" value={id} />
            <input name="title" required placeholder="Add a sub-task" className={field} />
            <button className="brut-btn">Add</button>
          </form>
        )}
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-xl font-bold">Blocked by ({blockers.length})</h2>
        <ul className="grid gap-2">
          {blockers.map((b) => (
            <li key={b.id} className="flex items-center gap-2">
              <Link href={`/tasks/${b.id}`} className="flex min-h-12 flex-1 items-center border-2 border-ink px-3 font-bold">{b.title}</Link>
              {!readOnly && (
                <form action={removeBlocker}>
                  <input type="hidden" name="taskId" value={id} />
                  <input type="hidden" name="blockedById" value={b.id} />
                  <button className="flex size-12 items-center justify-center border-2 border-ink" aria-label="Remove blocker"><X size={18} /></button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addBlocker} className="mt-3 flex gap-2">
            <input type="hidden" name="taskId" value={id} />
            <select name="blockedById" required className={field} defaultValue="">
              <option value="" disabled>Pick a task (300 most recent)</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <button className="brut-btn">Add</button>
          </form>
        )}
      </section>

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
