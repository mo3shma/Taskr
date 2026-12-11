import { currentBoardId } from "@/lib/boards";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { createProject } from "./actions";

type P = { id: string; name: string; description: string | null; total: number; done: number; overdue: number };

export default async function ProjectsPage() {
  const me = await requireUser();
  const boardId = await currentBoardId();
  const res = await db.execute(sql`
    select p.id, p.name, p.description, count(t.id)::int total,
           count(t.id) filter (where t.status = 'done')::int done,
           count(t.id) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue
    from projects p left join tasks t on t.project_id = p.id
    where p.board_id = ${boardId}
    group by p.id order by p.name`);
  const list = ((res as unknown as { rows?: P[] }).rows ?? (res as unknown as P[])) as P[];
  const canEdit = (me as { role?: string }).role !== "viewer";

  return (
    <div className="grid max-w-4xl gap-4">
      <h1 className="text-2xl font-bold">Projects</h1>
      {canEdit && (
        <form action={createProject} className="brut-card flex flex-wrap items-end gap-3 p-4">
          <label className="grid flex-1 gap-1 text-sm font-bold">
            New project
            <input name="name" required className="min-h-10 border-2 border-ink bg-card px-3" />
          </label>
          <button className="brut-btn">Create</button>
        </form>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {list.length === 0 && <li className="font-mono text-sm text-muted">No projects yet.</li>}
        {list.map((p) => {
          const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
          return (
            <li key={p.id}>
              <Link href={`/list?project=${p.id}&status=all`} className="brut-card block p-4 hover:-translate-y-0.5">
                <div className="text-lg font-bold">{p.name}</div>
                <div className="mt-2 h-4 border-2 border-ink bg-card"><div className="h-full bg-green" style={{ width: `${pct}%` }} /></div>
                <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs">
                  <span>{pct}% done</span><span>{p.total} tasks</span>
                  {p.overdue > 0 && <span className="border-2 border-[#111] bg-[#ff5c5c] px-1.5 text-[#111]">{p.overdue} overdue</span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
