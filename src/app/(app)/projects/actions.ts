"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { currentBoardId } from "@/lib/boards";
import { requireEditor } from "@/lib/permissions";

export async function createProject(fd: FormData) {
  const u = await requireEditor(fd);
  const d = z.object({ name: z.string().trim().min(1).max(200), description: z.string().max(2000).optional() }).parse(Object.fromEntries(fd));
  await db.insert(projects).values({ name: d.name, boardId: await currentBoardId(), description: d.description || null, createdBy: u.id });
  revalidatePath("/projects");
}

/** Create a project in the current board from a task form (returns the existing one if the name is taken). */
export async function createProjectInline(name: string): Promise<{ id: string; name: string } | null> {
  const u = await requireEditor();
  const n = z.string().trim().min(1).max(200).safeParse(name);
  if (!n.success) return null;
  const boardId = await currentBoardId();
  const [found] = await db.select({ id: projects.id, name: projects.name }).from(projects).where(and(eq(projects.boardId, boardId), eq(projects.name, n.data))).limit(1);
  if (found) return found;
  const [row] = await db.insert(projects).values({ name: n.data, boardId, createdBy: u.id }).returning({ id: projects.id, name: projects.name });
  revalidatePath("/", "layout");
  return row;
}
