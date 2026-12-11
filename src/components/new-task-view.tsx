import { asc } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskOptions, user } from "@/db/schema";
import { TaskForm } from "@/components/task-form";
import { requireEditor } from "@/lib/permissions";
import { createTaskFull } from "@/app/(app)/tasks/actions";

export async function NewTaskView({ section, title }: { section?: string; title?: string }) {
  await requireEditor();
  const [people, options, projectList] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select().from(taskOptions).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
  ]);
  return <TaskForm action={createTaskFull} values={{ section, title }} people={people} options={options} projects={projectList} submitLabel="Create task" />;
}
