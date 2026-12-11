"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { currentBoardId } from "@/lib/boards";
import { requireEditor } from "@/lib/permissions";

export async function createProject(fd: FormData) {
  const u = await requireEditor();
  const d = z.object({ name: z.string().trim().min(1).max(200), description: z.string().max(2000).optional() }).parse(Object.fromEntries(fd));
  await db.insert(projects).values({ name: d.name, boardId: await currentBoardId(), description: d.description || null, createdBy: u.id });
  revalidatePath("/projects");
}
