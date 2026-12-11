import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activity, attachments, comments, maintenanceBackups, projects, roadmapItems, roadmapItemTasks, taskAssignees, taskDependencies, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";

export async function buildBackup() {
  return {
    exportedAt: new Date().toISOString(),
    users: (await db.select().from(user)).map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })),
    projects: await db.select().from(projects),
    tasks: await db.select().from(tasks),
    taskAssignees: await db.select().from(taskAssignees),
    taskOptions: await db.select().from(taskOptions),
    taskOptionLinks: await db.select().from(taskOptionLinks),
    taskDependencies: await db.select().from(taskDependencies),
    comments: await db.select().from(comments),
    attachments: await db.select().from(attachments),
    activity: await db.select().from(activity),
    roadmapItems: await db.select().from(roadmapItems),
    roadmapItemTasks: await db.select().from(roadmapItemTasks),
  };
}

export async function saveBackupInDb(label: string) {
  const b = await buildBackup();
  await db.insert(maintenanceBackups).values({ label, data: JSON.stringify(b) });
  return { tasks: b.tasks.length, comments: b.comments.length };
}

/** Deletes every task (+ sub-tasks, comments, links, activity), roadmap and run logs. Keeps users, options, automations, board order. */
export async function wipeAllTasksNow() {
  const res = await db.execute(sql`select count(*)::int n from tasks`);
  const n = ((res as unknown as { rows?: { n: number }[] }).rows ?? (res as unknown as { n: number }[]))[0]?.n ?? 0;
  await db.execute(sql`delete from roadmap_items`);
  await db.execute(sql`delete from roadmap_suggestions`);
  await db.execute(sql`delete from roadmap_notes`);
  await db.execute(sql`delete from automation_runs`);
  await db.execute(sql`delete from notifications`);
  await db.execute(sql`delete from tasks where parent_id is not null`);
  await db.execute(sql`delete from tasks`);
  await db.execute(sql`delete from projects where name like 'Sim: %'`);
  await db.execute(sql`update automations set run_count = 0, last_run_at = null`);
  return n;
}
