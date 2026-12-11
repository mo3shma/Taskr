import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/db";
import {
  activity, attachments, comments, projects, roadmapItems, roadmapItemTasks, taskAssignees, taskDependencies, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Admin-only full backup of task data as JSON (people without password data). */
export async function GET() {
  const s = await getSession();
  if (!s || (s.user as { role?: string }).role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const data = {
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
  return new NextResponse(JSON.stringify(data), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="taskr-backup-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
