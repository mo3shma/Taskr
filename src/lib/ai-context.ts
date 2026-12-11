import { sql } from "drizzle-orm";
import { db } from "@/db";

type Rows<T> = T[];
async function q<T>(query: ReturnType<typeof sql>): Promise<Rows<T>> {
  const res = await db.execute(query);
  return ((res as unknown as { rows?: T[] }).rows ?? (res as unknown as T[])) as T[];
}

/** Compact, privacy-light snapshot of the workspace for the AI (titles, names, counts; no descriptions). */
export async function workspaceSnapshot(boardId: string) {
  const [bySection, perPerson, overdue, dueSoon, flow, projectsRows] = await Promise.all([
    q(sql`select coalesce(section::text,'none') as section, status::text as status, count(*)::int n from tasks where parent_id is null and board_id = ${boardId} group by 1,2 order by 1,2`),
    q(sql`select u.name, count(*) filter (where t.status <> 'done')::int open,
            count(*) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue,
            count(*) filter (where t.status = 'done' and t.completed_at > now() - interval '7 days')::int done_7d
          from task_assignees ta join "user" u on u.id = ta.user_id join tasks t on t.id = ta.task_id
          where ta.role = 'assignee' and t.parent_id is null and t.board_id = ${boardId} group by u.name order by open desc limit 30`),
    q(sql`select t.title, t.section::text section, t.due_end::text due, (current_date - t.due_end) days_late,
            (select string_agg(u.name, ', ') from task_assignees ta join "user" u on u.id = ta.user_id where ta.task_id = t.id and ta.role = 'assignee') who
          from tasks t where t.status <> 'done' and t.parent_id is null and t.board_id = ${boardId} and t.due_end < current_date order by t.due_end limit 25`),
    q(sql`select t.title, t.due_end::text due, t.priority::text priority from tasks t where t.status <> 'done' and t.parent_id is null and t.board_id = ${boardId} and t.due_end between current_date and current_date + 7 order by t.due_end limit 25`),
    q(sql`select (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and created_at > now() - interval '7 days') created_7d,
            (select count(*)::int from tasks where parent_id is null and board_id = ${boardId} and completed_at > now() - interval '7 days') completed_7d`),
    q(sql`select p.name, count(t.id)::int total, count(t.id) filter (where t.status='done')::int done,
            count(t.id) filter (where t.status <> 'done' and t.due_end < current_date)::int overdue
          from projects p left join tasks t on t.project_id = p.id and t.parent_id is null and t.board_id = ${boardId} where p.board_id = ${boardId} group by p.id order by p.name limit 30`),
  ]);
  return { today: new Date().toISOString().slice(0, 10), bySection, perPerson, overdue, dueSoon, flow: flow[0], projects: projectsRows };
}
