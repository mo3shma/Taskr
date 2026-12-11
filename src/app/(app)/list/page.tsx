import { Fragment } from "react";
import Link from "next/link";
import { FilterBar } from "@/components/filter-bar";
import { currentBoardId } from "@/lib/boards";
import { filterOptions, parseFilters, type RawParams } from "@/lib/filters";
import { SORTS, isOverdue, listTasks } from "@/lib/task-queries";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";
import { requireUser } from "@/lib/session";

const PAGE_SIZE = 50;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ListPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireUser();
  const sp = await searchParams;
  const boardId = await currentBoardId();
  const f = { ...parseFilters(sp), boardId };
  const sortParam = one(sp.sort);
  const sort = (sortParam && sortParam in SORTS ? sortParam : "due") as keyof typeof SORTS;
  const group = one(sp.group) === "project" ? "project" : one(sp.group) === "section" ? "section" : "";
  const page = Math.max(1, parseInt(one(sp.page) ?? "1", 10) || 1);

  const columns = withNone(await getSections(boardId));
  const [opts, { rows, total }] = await Promise.all([
    filterOptions(boardId),
    listTasks(f, { sort, group, page, pageSize: PAGE_SIZE }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) { const x = one(v); if (x && k !== "page") q.set(k, x); }
    q.set("page", String(p));
    return `/list?${q}`;
  };
  const sel = "min-h-10 border-2 border-ink bg-card px-3 text-sm";

  const groupOf = (r: (typeof rows)[number]) =>
    group === "project" ? (r.project ?? "No project")
    : group === "section" ? (columns.find((c) => c.value === (r.section ?? "none"))?.label ?? "")
    : null;
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">All tasks <span className="font-mono text-sm text-muted">{total}</span></h1>
      <FilterBar
        sections={columns.slice(1)}
        f={f}
        opts={opts}
        extra={
          <>
            <label className="grid gap-1 text-xs font-bold">
              Sort
              <select name="sort" defaultValue={sort} className={sel}>
                <option value="due">Due date</option>
                <option value="created">Newest</option>
                <option value="title">Name</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold">
              Group by
              <select name="group" defaultValue={group} className={sel}>
                <option value="">None</option>
                <option value="project">Project</option>
                <option value="section">Section</option>
              </select>
            </label>
          </>
        }
      />

      <div className="brut-card overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b-2 border-ink font-mono text-xs uppercase">
            <tr>
              <th className="p-3">Task</th><th className="p-3">Section</th><th className="p-3">Assignee</th>
              <th className="p-3">Department</th><th className="p-3">Region</th>
              <th className="p-3">Created</th><th className="p-3">Due</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-4 font-mono text-muted">No tasks match.</td></tr>
            )}
            {rows.map((r, i) => {
              const over = isOverdue(r);
              const col = columns.find((c) => c.value === (r.section ?? "none"));
              const g = groupOf(r);
              const header = g !== null && (i === 0 || g !== groupOf(rows[i - 1]));
              return (
                <Fragment key={r.id}>
                  {header && (
                    <tr className="border-b-2 border-ink bg-accent text-[#111]">
                      <td colSpan={7} className="p-2 font-bold">{g}</td>
                    </tr>
                  )}
                  <tr className="border-b border-ink/30" style={over ? { background: "#ff5c5c", color: "#111" } : undefined}>
                    <td className="p-3 font-bold" style={{ borderLeft: `8px solid ${col?.color}` }}>
                      <Link href={`/tasks/${r.id}`} className="hover:underline">{r.title}</Link>
                      {over && <span className="ml-2 border-2 border-[#111] bg-[#111] px-1.5 font-mono text-xs text-white">OVERDUE</span>}
                    </td>
                    <td className="p-3">{col?.label}</td>
                    <td className="p-3">{r.assignees ?? "—"}</td>
                    <td className="p-3">{r.labels.join(", ") || "—"}</td>
                    <td className="p-3">{r.regions.join(", ") || "—"}</td>
                    <td className="p-3 font-mono text-xs">{r.createdAt}</td>
                    <td className="p-3 font-mono text-xs">{r.dueEnd ?? "—"}</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center gap-3 font-mono text-sm">
        {page > 1 && <Link className="brut-btn" href={qs(page - 1)}>Previous</Link>}
        <span>Page {page} of {pages}</span>
        {page < pages && <Link className="brut-btn" href={qs(page + 1)}>Next</Link>}
      </div>
    </div>
  );
}
