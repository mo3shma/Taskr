import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { automationRuns, automations, tasks } from "@/db/schema";
import { requireAdmin } from "@/lib/session";

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireAdmin();
  const { id } = await searchParams;
  const valid = id && /^[0-9a-f-]{36}$/i.test(id) ? id : undefined;
  const q = db
    .select({ r: automationRuns, name: automations.name, title: tasks.title })
    .from(automationRuns)
    .innerJoin(automations, eq(automations.id, automationRuns.automationId))
    .leftJoin(tasks, eq(tasks.id, automationRuns.taskId));
  const rows = await (valid ? q.where(eq(automationRuns.automationId, valid)) : q).orderBy(desc(automationRuns.createdAt)).limit(100);
  return (
    <div className="grid max-w-3xl gap-3">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">Automation runs</h1><Link href="/automations" className="underline">Back</Link></div>
      <ul className="grid gap-2">
        {rows.map(({ r, name, title }) => (
          <li key={r.id} className="brut-flat grid gap-1 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <b>{name}</b>
              <span className={`font-mono text-xs ${r.status === "error" ? "text-red-600" : "text-muted"}`}>{r.status} · {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
            </div>
            {title && r.taskId && <Link href={`/tasks/${r.taskId}`} className="underline">{title}</Link>}
            {r.detail && <pre className="whitespace-pre-wrap text-xs text-muted">{r.detail}</pre>}
          </li>
        ))}
        {rows.length === 0 && <li className="brut-card p-4 text-sm">No runs yet.</li>}
      </ul>
    </div>
  );
}
