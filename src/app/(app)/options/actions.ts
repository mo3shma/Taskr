"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { taskOptions } from "@/db/schema";
import { requireEditor } from "@/lib/permissions";
import { addSection } from "@/app/(app)/board/actions";
import { createProjectInline } from "@/app/(app)/projects/actions";

const KINDS = ["label", "region", "weight", "tag"] as const;

/** Create a label / region / weight / tag from a task form. Anyone who can edit may add one. */
export async function createOption(kind: string, name: string): Promise<{ id: string; name: string } | null> {
  await requireEditor();
  const k = z.enum(KINDS).safeParse(kind);
  const n = z.string().trim().min(1).max(60).safeParse(name);
  if (!k.success || !n.success) return null;
  const [found] = await db.select({ id: taskOptions.id, name: taskOptions.name }).from(taskOptions)
    .where(sql`${taskOptions.kind} = ${k.data} and lower(${taskOptions.name}) = ${n.data.toLowerCase()}`).limit(1);
  if (found) return found;
  const [row] = await db.insert(taskOptions).values({ kind: k.data, name: n.data }).onConflictDoNothing().returning({ id: taskOptions.id, name: taskOptions.name });
  if (row) { revalidatePath("/", "layout"); return row; }
  const [again] = await db.select({ id: taskOptions.id, name: taskOptions.name }).from(taskOptions)
    .where(sql`${taskOptions.kind} = ${k.data} and ${taskOptions.name} = ${n.data}`).limit(1);
  return again ?? null;
}

/** Wrappers shaped for the task form's "create in place" controls. */
export async function createSectionOption(name: string) {
  const r = await addSection(name);
  return r.ok && r.key ? { value: r.key, label: r.name ?? name, color: r.color } : null;
}
export async function createProjectOption(name: string) {
  const p = await createProjectInline(name);
  return p ? { value: p.id, label: p.name } : null;
}
