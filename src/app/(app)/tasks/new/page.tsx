import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { projects, taskOptions, user } from "@/db/schema";
import { TaskForm } from "@/components/task-form";
import { requireEditor } from "@/lib/permissions";
import { createTaskFull } from "../actions";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ section?: string; title?: string }> }) {
  await requireEditor();
  const { section, title } = await searchParams;
  const [people, options, projectList] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db.select().from(taskOptions).orderBy(asc(taskOptions.name)),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
  ]);
  return (
    <div className="grid max-w-3xl gap-6">
      <Link href="/board" className="inline-flex min-h-12 items-center gap-2 font-bold">
        <ArrowLeft size={20} /> Back to board
      </Link>
      <h1 className="text-3xl font-bold">New task</h1>
      <TaskForm
        action={createTaskFull}
        values={{ section, title }}
        people={people}
        options={options}
        projects={projectList}
        submitLabel="Create task"
      />
    </div>
  );
}
