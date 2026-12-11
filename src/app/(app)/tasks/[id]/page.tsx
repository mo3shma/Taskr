import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, ne, sql } from "drizzle-orm";
import { ArrowLeft, FileSpreadsheet, FileText, Image as ImageIcon, Link2, Presentation, X } from "lucide-react";
import { db } from "@/db";
import {
  activity, attachments, comments, projects, taskAssignees, taskDependencies, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";
import { TaskForm } from "@/components/task-form";
import { requireUser } from "@/lib/session";
import { SECTIONS } from "@/lib/tasks";
import { addBlocker, addComment, addLink, deleteLink, addSubtask, deleteComment, deleteTask, removeBlocker, toggleSubtask, updateTask } from "../actions";

function LinkIcon({ url }: { url: string }) {
  const u = url.toLowerCase();
  const p = { size: 16, className: "shrink-0" };
  if (u.includes("docs.google.com/spreadsheets") || /\.(xlsx?|csv)(\?|$)/.test(u)) return <FileSpreadsheet {...p} />;
  if (u.includes("docs.google.com/presentation") || /\.(pptx?)(\?|$)/.test(u)) return <Presentation {...p} />;
  if (u.includes("docs.google.com/document") || /\.(docx?|pdf|txt)(\?|$)/.test(u)) return <FileText {...p} />;
  if (/\.(png|jpe?g|gif|webp|svg)(\?|$)/.test(u)) return <ImageIcon {...p} />;
  return <Link2 {...p} />;
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) notFound();

  const [people, options, projectList, links, assigned, subtasks, blockers, candidates, log, thread, links2] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select().from(taskOptions).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
    db.select({ id: taskOptionLinks.optionId }).from(taskOptionLinks).where(eq(taskOptionLinks.taskId, id)),
    db.select().from(taskAssignees).where(eq(taskAssignees.taskId, id)),
    db.select({
      id: tasks.id, title: tasks.title, status: tasks.status, due: tasks.dueEnd,
      who: sql<string | null>`(select string_agg(u.name, ', ') from task_assignees ta join "user" u on u.id = ta.user_id where ta.task_id = tasks.id and ta.role = 'assignee')`,
    }).from(tasks).where(eq(tasks.parentId, id)).orderBy(asc(tasks.createdAt)),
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
    db
      .select({ id: comments.id, body: comments.body, at: comments.createdAt, userId: comments.userId, who: user.name })
      .from(comments)
      .leftJoin(user, eq(user.id, comments.userId))
      .where(eq(comments.taskId, id))
      .orderBy(asc(comments.createdAt)),
    db.select().from(attachments).where(eq(attachments.taskId, id)).orderBy(asc(attachments.createdAt)),
  ]);

  const readOnly = (me as { role?: string }).role === "viewer";
  const field = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm";
  const inline = "min-h-10 border-2 border-ink bg-card px-3 text-sm";
  const section = SECTIONS.find((s) => s.value === task.section);

  return (
    <div className="grid max-w-3xl gap-4">
      <Link href="/board" className="inline-flex min-h-10 items-center gap-2 font-bold">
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
        <h2 className="mb-3 text-sm font-bold">Sub-tasks ({subtasks.filter((x) => x.status === "done").length}/{subtasks.length})</h2>
        <ul className="grid gap-1.5">
          {subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-2 border border-ink/40 px-2 py-1.5 text-sm">
              {readOnly ? (
                <span className="font-mono text-xs">{s.status === "done" ? "[x]" : "[ ]"}</span>
              ) : (
                <form action={toggleSubtask}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="parentId" value={id} />
                  <button aria-label={s.status === "done" ? "Mark not done" : "Mark done"} className="flex size-5 items-center justify-center border-2 border-ink text-xs font-bold" style={s.status === "done" ? { background: "#7be0a0", color: "#111" } : undefined}>
                    {s.status === "done" ? "✓" : ""}
                  </button>
                </form>
              )}
              <Link href={`/tasks/${s.id}`} className={`flex-1 font-semibold hover:underline ${s.status === "done" ? "line-through opacity-60" : ""}`}>{s.title}</Link>
              {s.who && <span className="font-mono text-xs text-muted">{s.who}</span>}
              {s.due && <span className="font-mono text-xs text-muted">{s.due}</span>}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addSubtask} className="mt-3 flex flex-wrap gap-2">
            <input type="hidden" name="parentId" value={id} />
            <input name="title" required placeholder="Add a sub-task" className={`${inline} min-w-48 flex-1`} />
            <select name="assignee" className={inline} defaultValue="">
              <option value="">Unassigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input name="due" type="date" aria-label="Due date" className={inline} />
            <button className="brut-btn">Add</button>
          </form>
        )}
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-sm font-bold">Links and files ({links2.length})</h2>
        <ul className="grid gap-1.5">
          {links2.length === 0 && <li className="font-mono text-xs text-muted">No links yet. Paste a Google Drive or any web link.</li>}
          {links2.map((a) => (
            <li key={a.id} className="flex items-center gap-2 border border-ink/40 px-2 py-1.5 text-sm">
              <LinkIcon url={a.url} />
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-semibold hover:underline" title={a.url}>{a.name}</a>
              {!readOnly && (
                <form action={deleteLink}><input type="hidden" name="id" value={a.id} /><button className="flex size-6 items-center justify-center border border-ink" aria-label={`Remove ${a.name}`}><X size={14} /></button></form>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addLink} className="mt-3 flex flex-wrap gap-2">
            <input type="hidden" name="taskId" value={id} />
            <input name="url" required placeholder="Paste a link (Google Drive, etc.)" className={`${inline} min-w-48 flex-[2]`} />
            <input name="name" placeholder="Title (optional)" className={`${inline} min-w-32 flex-1`} />
            <button className="brut-btn">Add link</button>
          </form>
        )}
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-sm font-bold">Comments ({thread.length})</h2>
        <ul className="grid gap-2">
          {thread.length === 0 && <li className="font-mono text-xs text-muted">No comments yet.</li>}
          {thread.map((c) => (
            <li key={c.id} className="border border-ink/40 p-2 text-sm">
              <div className="mb-1 flex items-center justify-between gap-2 font-mono text-xs text-muted">
                <span><b className="text-ink">{c.who ?? "Someone"}</b> · {c.at.toISOString().slice(0, 16).replace("T", " ")}</span>
                {!readOnly && (c.userId === me.id || (me as { role?: string }).role === "admin") && (
                  <form action={deleteComment}><input type="hidden" name="id" value={c.id} /><button className="underline">delete</button></form>
                )}
              </div>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addComment} className="mt-3 grid gap-2">
            <input type="hidden" name="taskId" value={id} />
            <textarea name="body" required rows={3} maxLength={5000} placeholder="Write a comment" className={`${field} py-2`} />
            <div><button className="brut-btn">Comment</button></div>
          </form>
        )}
      </section>

      <section className="brut-card p-4">
        <h2 className="mb-3 text-base font-bold">Blocked by ({blockers.length})</h2>
        <ul className="grid gap-2">
          {blockers.map((b) => (
            <li key={b.id} className="flex items-center gap-2">
              <Link href={`/tasks/${b.id}`} className="flex min-h-10 flex-1 items-center border-2 border-ink px-3 font-bold">{b.title}</Link>
              {!readOnly && (
                <form action={removeBlocker}>
                  <input type="hidden" name="taskId" value={id} />
                  <input type="hidden" name="blockedById" value={b.id} />
                  <button className="flex size-10 items-center justify-center border-2 border-ink" aria-label="Remove blocker"><X size={18} /></button>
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
        <h2 className="mb-3 text-base font-bold">Activity</h2>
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
