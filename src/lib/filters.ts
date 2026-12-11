import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskOptions, user } from "@/db/schema";
import type { TaskFilters } from "./task-queries";

export type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export function parseFilters(sp: RawParams): TaskFilters {
  const status = one(sp.status);
  return {
    q: one(sp.q)?.slice(0, 100),
    status: status === "done" || status === "all" ? status : "open",
    section: one(sp.section),
    dept: one(sp.dept),
    region: one(sp.region),
    person: one(sp.person),
    project: one(sp.project),
    overdueOnly: one(sp.overdue) === "1",
  };
}

export async function filterOptions(boardId?: string) {
  const [people, opts, projectList] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select({ kind: taskOptions.kind, name: taskOptions.name }).from(taskOptions).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).where(boardId ? eq(projects.boardId, boardId) : undefined).orderBy(asc(projects.name)),
  ]);
  return {
    people,
    labels: opts.filter((o) => o.kind === "label").map((o) => o.name),
    regions: opts.filter((o) => o.kind === "region").map((o) => o.name),
    projects: projectList,
  };
}
