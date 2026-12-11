import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, ne, sql } from "drizzle-orm";
import { Maximize2, FileSpreadsheet, FileText, Image as ImageIcon, Link2, ListChecks, MessageSquare, Paperclip, Presentation, ShieldAlert, X, History, Plus } from "lucide-react";
import { db } from "@/db";
import {
  activity, attachments, comments, projects, taskAssignees, taskDependencies, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";
import { TaskForm } from "@/components/task-form";
import { requireUser } from "@/lib/session";
import { addBlocker, addComment, addLink, deleteLink, addSubtask, deleteComment, deleteTask, removeBlocker, toggleSubtask, updateTask } from "@/app/(app)/tasks/actions";

function LinkIcon({ url }: { url: string }) {
  const u = url.toLowerCase();
  const p = { size: 16, className: "shrink-0" };
  if (u.includes("docs.google.com/spreadsheets") || /\.(xlsx?|csv)(\?|$)/.test(u)) return <FileSpreadsheet {...p} />;
  if (u.includes("docs.google.com/presentation") || /\.(pptx?)(\?|$)/.test(u)) return <Presentation {...p} />;
  if (u.includes("docs.google.com/document") || /\.(docx?|pdf|txt)(\?|$)/.test(u)) return <FileText {...p} />;
  if (/\.(png|jpe?g|gif|webp|svg)(\?|$)/.test(u)) return <ImageIcon {...p} />;
  return <Link2 {...p} />;
}


function H({ icon: Icon, children }: { icon: React.ComponentType<{ size?: number }>; children: React.ReactNode }) {
  return <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Icon size={16} />{children}</h2>;
}
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const STATUS_PILL: Record<string, [string, string]> = { done: ["Done", "#bfe3c8"], in_progress: ["In progress", "#bcd6ea"], not_started: ["Not started", "var(--accent)"] };

/** The whole task: used both as a full page and inside the modal. */
export async function TaskView({ id, inModal = false }: { id: string; inModal?: boolean }) {
  const me = await requireUser();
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
  const inline = "min-h-8 rounded-md border border-ink bg-card px-2 text-sm";
  const done = subtasks.filter((x) => x.status === "done").length;

  return (
    <div className="grid gap-6">
      {inModal && (
        <div className="-mb-3 flex justify-end">
          {/* plain anchor = full document load, so the intercepting modal route is bypassed */}
          <a href={`/tasks/${id}`} className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-muted hover:bg-accent">
            <Maximize2 size={14} /> Open as page
          </a>
        </div>
      )}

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
        <button formAction={deleteTask} formNoValidate className="rounded px-2 py-1 text-xs text-muted hover:bg-accent hover:text-[#b42318]">Delete task</button>
      </TaskForm>

      <section>
        <H icon={ListChecks}>Sub-tasks <span className="font-normal text-muted">{done}/{subtasks.length}</span></H>
        <ul className="grid">
          {subtasks.map((s) => {
            const [label, color] = STATUS_PILL[s.status] ?? STATUS_PILL.not_started;
            return (
              <li key={s.id} className="flex items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-accent">
                {readOnly ? (
                  <span className="text-xs">{s.status === "done" ? "☑" : "☐"}</span>
                ) : (
                  <form action={toggleSubtask}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="parentId" value={id} />
                    <button aria-label={s.status === "done" ? "Mark not done" : "Mark done"} className="flex size-4 items-center justify-center rounded-sm border border-ink text-[10px]" style={s.status === "done" ? { background: "var(--primary)", color: "#fff", borderColor: "var(--primary)" } : undefined}>
                      {s.status === "done" ? "✓" : ""}
                    </button>
                  </form>
                )}
                <Link href={`/tasks/${s.id}`} className={`min-w-0 flex-1 truncate font-medium ${s.status === "done" ? "text-muted line-through" : ""}`}>{s.title}</Link>
                <span className="hidden rounded px-1.5 text-xs text-[#111] sm:inline" style={{ background: color }}>{label}</span>
                {s.who && <span className="hidden items-center gap-1 text-xs text-muted sm:flex"><span className="flex size-4 items-center justify-center rounded-full bg-blue text-[8px] text-[#111]">{initials(s.who)}</span>{s.who.split(",")[0]}</span>}
                {s.due && <span className="text-xs text-muted">{s.due}</span>}
              </li>
            );
          })}
        </ul>
        {!readOnly && (
          <details className="mt-1">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded px-1.5 py-1 text-sm text-muted hover:bg-accent"><Plus size={14} /> Add new</summary>
            <form action={addSubtask} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="parentId" value={id} />
              <input name="title" required placeholder="Sub-task name" className={`${inline} min-w-40 flex-1`} />
              <select name="assignee" className={inline} defaultValue="" aria-label="Assignee">
                <option value="">Unassigned</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input name="due" type="date" aria-label="Due date" className={inline} />
              <button className="brut-btn">Add</button>
            </form>
          </details>
        )}
      </section>

      <section>
        <H icon={Paperclip}>Links and files <span className="font-normal text-muted">{links2.length}</span></H>
        <ul className="grid">
          {links2.length === 0 && <li className="px-1 text-sm text-muted">Paste a Google Drive or any web link.</li>}
          {links2.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-accent">
              <LinkIcon url={a.url} />
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline" title={a.url}>{a.name}</a>
              {!readOnly && (
                <form action={deleteLink}><input type="hidden" name="id" value={a.id} /><button className="flex size-6 items-center justify-center rounded text-muted hover:bg-accent" aria-label={`Remove ${a.name}`}><X size={14} /></button></form>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addLink} className="mt-2 flex flex-wrap gap-2">
            <input type="hidden" name="taskId" value={id} />
            <input name="url" required placeholder="Paste a link" className={`${inline} min-w-40 flex-[2]`} />
            <input name="name" placeholder="Title (optional)" className={`${inline} min-w-28 flex-1`} />
            <button className="brut-btn">Add link</button>
          </form>
        )}
      </section>

      <section>
        <H icon={ShieldAlert}>Blocked by <span className="font-normal text-muted">{blockers.length}</span></H>
        <ul className="grid">
          {blockers.map((b) => (
            <li key={b.id} className="flex items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-accent">
              <Link href={`/tasks/${b.id}`} className="min-w-0 flex-1 truncate font-medium">{b.title}</Link>
              {!readOnly && (
                <form action={removeBlocker}>
                  <input type="hidden" name="taskId" value={id} />
                  <input type="hidden" name="blockedById" value={b.id} />
                  <button className="flex size-6 items-center justify-center rounded text-muted hover:bg-accent" aria-label="Remove blocker"><X size={14} /></button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addBlocker} className="mt-1 flex gap-2">
            <input type="hidden" name="taskId" value={id} />
            <select name="blockedById" required className={`${inline} min-w-0 flex-1`} defaultValue="" aria-label="Blocked by">
              <option value="" disabled>Add a blocking task…</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <button className="brut-btn">Add</button>
          </form>
        )}
      </section>

      <section>
        <H icon={MessageSquare}>Discussions</H>
        <ul className="grid gap-3">
          {thread.map((c) => (
            <li key={c.id} className="flex gap-2 text-sm">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-blue text-[10px] font-semibold text-[#111]">{initials(c.who ?? "?")}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <b className="text-sm font-medium text-ink">{c.who ?? "Automation"}</b>
                  <span>{c.at.toISOString().slice(0, 16).replace("T", " ")}</span>
                  {!readOnly && (c.userId === me.id || (me as { role?: string }).role === "admin") && (
                    <form action={deleteComment} className="ml-auto"><input type="hidden" name="id" value={c.id} /><button className="hover:underline">Delete</button></form>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form action={addComment} className="mt-3 flex items-start gap-2">
            <input type="hidden" name="taskId" value={id} />
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-semibold">{initials(me.name)}</span>
            <textarea name="body" required rows={1} maxLength={5000} placeholder="Add a comment…" className="min-h-8 flex-1 rounded-md border border-ink bg-card px-2 py-1 text-sm" />
            <button className="brut-btn">Comment</button>
          </form>
        )}
      </section>

      <details>
        <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded px-1.5 py-1 text-sm text-muted hover:bg-accent"><History size={14} /> Activity ({log.length})</summary>
        <ul className="mt-2 grid gap-1.5 text-sm text-muted">
          {log.map((l, i) => (
            <li key={i}><span className="text-ink">{l.who ?? "Automation"}</span> {l.action} · {l.at.toISOString().slice(0, 16).replace("T", " ")}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
