import { and, eq, inArray } from "drizzle-orm";
import { currentBoardId } from "@/lib/boards";
import { z } from "zod";
import { db } from "@/db";
import { projects, taskAssignees, taskOptionLinks, taskOptions } from "@/db/schema";

const sectionValues = [
  "sprint_backlog", "product_backlog", "tech_issues", "uat",
  "closed_weekly_meeting", "hold", "in_progress", "done",
] as const;

export const taskFields = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(20000).optional(),
  section: z.enum([...sectionValues, ""]),
  status: z.enum(["not_started", "in_progress", "done"]),
  priority: z.enum(["low", "medium", "high"]),
  taskType: z.enum(["default", "approval", "milestone"]),
  dueStart: z.string().optional(),
  dueEnd: z.string().optional(),
  triage: z.enum(["", "inbox", "upcoming"]).optional(),
  projectId: z.string().optional(),
  newProject: z.string().trim().max(200).optional(),
});

export function parseTaskForm(fd: FormData) {
  const raw = Object.fromEntries(
    [...fd.entries()].filter(([k]) => !["assignees", "collaborators", "options"].includes(k)),
  );
  const base = taskFields.parse(raw);
  return {
    base,
    assignees: fd.getAll("assignees").map(String),
    collaborators: fd.getAll("collaborators").map(String),
    options: fd.getAll("options").map(String).filter((v) => /^[0-9a-f-]{36}$/i.test(v)),
  };
}

export async function resolveProject(base: z.infer<typeof taskFields>, userId: string) {
  if (base.newProject) {
    const boardId = await currentBoardId();
    const [existing] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.name, base.newProject), eq(projects.boardId, boardId)));
    if (existing) return existing.id;
    const [p] = await db.insert(projects).values({ name: base.newProject, boardId, createdBy: userId }).returning({ id: projects.id });
    return p.id;
  }
  return base.projectId && /^[0-9a-f-]{36}$/i.test(base.projectId) ? base.projectId : null;
}

export function taskValues(base: z.infer<typeof taskFields>, projectId: string | null) {
  return {
    title: base.title,
    description: base.description || null,
    section: base.section || null,
    status: base.status,
    priority: base.priority,
    taskType: base.taskType,
    dueStart: base.dueStart || null,
    dueEnd: base.dueEnd || null,
    triage: base.triage || null,
    projectId,
    completedAt: base.status === "done" ? new Date() : null,
  };
}

/** Replace only the people, or only the option links (used by dirty-only autosave). */
export async function savePeople(taskId: string, r: { assignees: string[]; collaborators: string[] }) {
  const collaborators = r.collaborators.filter((u) => !r.assignees.includes(u));
  await db.delete(taskAssignees).where(eq(taskAssignees.taskId, taskId));
  const people = [
    ...r.assignees.map((userId) => ({ taskId, userId, role: "assignee" as const })),
    ...collaborators.map((userId) => ({ taskId, userId, role: "collaborator" as const })),
  ];
  if (people.length) await db.insert(taskAssignees).values(people);
}
export async function saveOptions(taskId: string, options: string[]) {
  const valid = options.length ? (await db.select({ id: taskOptions.id }).from(taskOptions).where(inArray(taskOptions.id, options))).map((o) => o.id) : [];
  await db.delete(taskOptionLinks).where(eq(taskOptionLinks.taskId, taskId));
  if (valid.length) await db.insert(taskOptionLinks).values(valid.map((optionId) => ({ taskId, optionId })));
}

/** Replace people and option links for a task. */
export async function saveRelations(
  taskId: string,
  r: { assignees: string[]; collaborators: string[]; options: string[] },
) {
  const collaborators = r.collaborators.filter((u) => !r.assignees.includes(u));
  const validOptions = r.options.length
    ? (await db.select({ id: taskOptions.id }).from(taskOptions).where(inArray(taskOptions.id, r.options))).map((o) => o.id)
    : [];
  await db.delete(taskAssignees).where(eq(taskAssignees.taskId, taskId));
  await db.delete(taskOptionLinks).where(eq(taskOptionLinks.taskId, taskId));
  const people = [
    ...r.assignees.map((userId) => ({ taskId, userId, role: "assignee" as const })),
    ...collaborators.map((userId) => ({ taskId, userId, role: "collaborator" as const })),
  ];
  if (people.length) await db.insert(taskAssignees).values(people);
  if (validOptions.length) await db.insert(taskOptionLinks).values(validOptions.map((optionId) => ({ taskId, optionId })));
}

