import { NavSelect } from "@/components/nav-select";
import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskAssignees, taskOptionLinks, taskOptions, tasks, user } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { withNone } from "@/lib/tasks";
import { getAllSections } from "@/lib/sections";

type SP = { tab?: string; status?: string; dept?: string; project?: string };

const TABS = [
  { id: "assigned", label: "Assigned to me" },
  { id: "collab", label: "Collaborating" },
  { id: "inbox", label: "Inbox" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
] as const;

export default async function MyDashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? sp.tab! : "assigned";
  const status = sp.status === "done" || sp.status === "all" ? sp.status : "open";

  const columns = withNone(await getAllSections());
  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      section: tasks.section,
      status: tasks.status,
      dueEnd: tasks.dueEnd,
      triage: tasks.triage,
      createdAt: sql<string>`to_char(${tasks.createdAt}, 'YYYY-MM-DD')`,
      project: projects.name,
      projectId: projects.id,
      myRole: taskAssignees.role,
      assignees: sql<string | null>`(select string_agg(u.name, ', ') from ${taskAssignees} ta join ${user} u on u.id = ta.user_id where ta.task_id = ${tasks.id} and ta.role = 'assignee')`,
      collaborators: sql<string | null>`(select string_agg(u.name, ', ') from ${taskAssignees} ta join ${user} u on u.id = ta.user_id where ta.task_id = ${tasks.id} and ta.role = 'collaborator' and ta.user_id <> ${me.id})`,
      labels: sql<string[]>`coalesce((select array_agg(o.name) from ${taskOptionLinks} l join ${taskOptions} o on o.id = l.option_id where l.task_id = ${tasks.id} and o.kind = 'label'), '{}')`,
    })
    .from(taskAssignees)
    .innerJoin(tasks, eq(tasks.id, taskAssignees.taskId))
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(eq(taskAssignees.userId, me.id))
    .orderBy(asc(tasks.dueEnd))
    .limit(300);

  const [labelOptions, projectList] = await Promise.all([
    db.select({ name: taskOptions.name }).from(taskOptions).where(eq(taskOptions.kind, "label")).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = (r: (typeof rows)[number]) => !!r.dueEnd && r.dueEnd < today && r.status !== "done";
  const weekEnd = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10);

  const openRows = rows.filter((r) => r.status !== "done");
  const counts = {
    assigned: openRows.filter((r) => r.myRole === "assignee").length,
    collab: openRows.filter((r) => r.myRole === "collaborator").length,
    inbox: openRows.filter((r) => r.triage === "inbox").length,
    upcoming: openRows.filter((r) => r.triage === "upcoming").length,
    overdue: rows.filter(isOverdue).length,
    dueWeek: openRows.filter((r) => r.dueEnd && r.dueEnd >= today && r.dueEnd <= weekEnd).length,
  };

  const shown = rows
    .filter((r) => {
      if (tab === "assigned") return r.myRole === "assignee";
      if (tab === "collab") return r.myRole === "collaborator";
      if (tab === "inbox") return r.triage === "inbox";
      if (tab === "upcoming") return r.triage === "upcoming";
      return isOverdue(r);
    })
    .filter((r) => (tab === "overdue" ? true : status === "all" ? true : status === "done" ? r.status === "done" : r.status !== "done"))
    .filter((r) => !sp.dept || r.labels.includes(sp.dept))
    .filter((r) => !sp.project || r.projectId === sp.project);

  const href = (t: string) => {
    const q = new URLSearchParams({ tab: t });
    if (sp.status) q.set("status", sp.status);
    if (sp.dept) q.set("dept", sp.dept);
    if (sp.project) q.set("project", sp.project);
    return `/me?${q}`;
  };
  const field = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm sm:w-auto";

  return (
    <div className="grid max-w-5xl gap-4">
      <div>
        <h1 className="text-2xl font-bold">My dashboard</h1>
        <p className="font-mono text-sm text-muted">{me.name}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Open assigned", counts.assigned, "color-mix(in srgb, var(--blue) 45%, var(--card))"],
          ["Collaborating", counts.collab, "var(--accent)"],
          ["Due in 7 days", counts.dueWeek, "color-mix(in srgb, var(--green) 32%, var(--card))"],
          ["Overdue", counts.overdue, counts.overdue ? "color-mix(in srgb, #e5484d 55%, var(--card))" : "var(--card)"],
        ].map(([label, n, c]) => (
          <div key={label as string} className="brut-card p-3" style={{ background: c as string }}>
            <div className="text-2xl font-bold">{n}</div>
            <div className="font-mono text-xs">{label}</div>
          </div>
        ))}
      </div>

      <div className="md:hidden">
        <NavSelect label="Dashboard view" value={href(tab)} options={TABS.map((t) => ({ href: href(t.id), label: `${t.label} (${counts[t.id]})` }))} />
      </div>
      <nav className="hidden gap-2 overflow-x-auto pb-1 md:flex" aria-label="Dashboard tabs">
        {TABS.map((t) => (
          <Link
            key={t.id} href={href(t.id)} aria-current={tab === t.id ? "page" : undefined}
            className={`flex min-h-10 shrink-0 items-center border-2 border-ink px-3 font-bold ${tab === t.id ? "bg-accent text-[#111] shadow-[2px_2px_0_0_var(--ink)]" : "bg-card"}`}
          >
            {t.label} <span className="ml-2 font-mono text-xs">{counts[t.id]}</span>
          </Link>
        ))}
      </nav>

      <form className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <input type="hidden" name="tab" value={tab} />
        <label className="grid gap-1 text-xs font-bold">
          Status
          <select name="status" defaultValue={status} className={field}>
            <option value="open">Open</option>
            <option value="done">Done</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Department
          <select name="dept" defaultValue={sp.dept ?? ""} className={field}>
            <option value="">All</option>
            {labelOptions.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Project
          <select name="project" defaultValue={sp.project ?? ""} className={field}>
            <option value="">All</option>
            {projectList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="brut-btn">Apply</button>
      </form>

      <ul className="grid gap-3">
        {shown.length === 0 && <li className="brut-card p-4 font-mono text-sm text-muted">Nothing here.</li>}
        {shown.map((r) => {
          const over = isOverdue(r);
          const col = columns.find((c) => c.value === (r.section ?? "none"));
          return (
            <li key={r.id}>
              <Link
                href={`/tasks/${r.id}`}
                className="brut-card block p-3 hover:-translate-y-0.5"
                style={{ borderLeftWidth: 10, borderLeftColor: col?.color, ...(over ? { background: "#ff5c5c", color: "#111" } : {}) }}
              >
                <div className="font-bold">{r.title}</div>
                <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-xs">
                  {over && <span className="border-2 border-[#111] bg-[#111] px-1.5 font-bold text-white">OVERDUE</span>}
                  <span className="border-2 border-ink bg-card px-1.5 text-ink">{col?.label}</span>
                  <span className="border-2 border-ink bg-card px-1.5 text-ink">{r.status.replace("_", " ")}</span>
                  {r.labels.map((l) => <span key={l} className="border-2 border-ink bg-pink px-1.5 text-[#111]">{l}</span>)}
                  {r.project && <span className="border-2 border-ink bg-blue px-1.5 text-[#111]">{r.project}</span>}
                </div>
                <div className="mt-2 grid gap-x-4 gap-y-1 font-mono text-xs sm:grid-cols-3">
                  <span>Created {r.createdAt}</span>
                  <span>Due {r.dueEnd ?? "none"}</span>
                  <span>
                    {r.myRole === "collaborator"
                      ? `Collaborating · assignee: ${r.assignees ?? "unassigned"}`
                      : r.collaborators ? `With: ${r.collaborators}` : "Just me"}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
