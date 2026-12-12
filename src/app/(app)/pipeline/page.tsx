import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskAssignees, tasks, user } from "@/db/schema";
import { currentBoard } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { stageOf, type PipeTask } from "@/lib/pipeline";
import { PipelineView, type PipeLane } from "@/components/pipeline-view";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  await requireUser();
  const board = await currentBoard();
  const tid = sql.raw('"tasks"."id"');
  const [projectRows, rows] = await Promise.all([
    db.select({ id: projects.id, name: projects.name, color: projects.color }).from(projects).where(eq(projects.boardId, board.id)).orderBy(asc(projects.name)),
    db.select({
      id: tasks.id, title: tasks.title, section: tasks.section, status: tasks.status, priority: tasks.priority, due: tasks.dueEnd, projectId: tasks.projectId,
      created: sql<string>`to_char(${tasks.createdAt}, 'YYYY-MM-DD')`, doneAt: sql<string | null>`to_char(${tasks.completedAt}, 'YYYY-MM-DD')`,
      assignee: sql<string | null>`(select u.name from ${taskAssignees} ta join ${user} u on u.id = ta.user_id where ta.task_id = ${tid} and ta.role = 'assignee' limit 1)`,
      assigneeId: sql<string | null>`(select ta.user_id from ${taskAssignees} ta where ta.task_id = ${tid} and ta.role = 'assignee' limit 1)`,
      subTotal: sql<number>`(select count(*)::int from tasks c where c.parent_id = ${tid})`,
      subDone: sql<number>`(select count(*)::int from tasks c where c.parent_id = ${tid} and c.status = 'done')`,
    }).from(tasks)
      .where(and(eq(tasks.boardId, board.id), sql`${tasks.parentId} is null`,
        sql`(${tasks.status} <> 'done' or ${tasks.completedAt} is null or ${tasks.completedAt} > now() - interval '45 days')`))
      .orderBy(sql`${tasks.dueEnd} asc nulls last`, asc(tasks.position)).limit(6000),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const mk = (r: (typeof rows)[number], project: string | null): PipeTask => {
    const stage = stageOf(r.section, r.status);
    return {
      id: r.id, title: r.title, stage, section: r.section, priority: r.priority, due: r.due, overdue: !!r.due && r.due < today && stage !== "done",
      assignee: r.assignee, assigneeId: r.assigneeId, project, subTotal: r.subTotal, subDone: r.subDone, doneAt: r.doneAt, createdAt: r.created,
    };
  };
  const lanes: PipeLane[] = [
    ...projectRows.map((p) => ({ id: p.id, name: p.name, color: p.color, tasks: rows.filter((r) => r.projectId === p.id).map((r) => mk(r, p.name)) })),
    { id: null, name: "No project yet", color: "#9a9a94", tasks: rows.filter((r) => !r.projectId).map((r) => mk(r, null)) },
  ].filter((l) => l.tasks.length > 0);
  return <PipelineView lanes={lanes} boardName={board.name} today={today} />;
}
