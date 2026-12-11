import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { boardSections, tasks } from "@/db/schema";
import type { ColumnDef } from "@/lib/tasks";

/** Sections (board columns) of one board, in order. */
export async function getSections(boardId: string): Promise<ColumnDef[]> {
  const rows = await db.select().from(boardSections).where(eq(boardSections.boardId, boardId)).orderBy(asc(boardSections.position), asc(boardSections.createdAt));
  return rows.map((r) => ({ value: r.key, label: r.name, color: r.color }));
}

/** Sections of every board merged by key (for pages that span boards, like My tasks). */
export async function getAllSections(): Promise<ColumnDef[]> {
  const rows = await db.select().from(boardSections).orderBy(asc(boardSections.position));
  const seen = new Map<string, ColumnDef>();
  for (const r of rows) if (!seen.has(r.key)) seen.set(r.key, { value: r.key, label: r.name, color: r.color });
  return [...seen.values()];
}

/** Section keys that are valid for the board a task lives on. */
export async function sectionKeysForTask(taskId: string): Promise<string[]> {
  const [t] = await db.select({ b: tasks.boardId }).from(tasks).where(eq(tasks.id, taskId));
  if (!t?.b) return [];
  return (await getSections(t.b)).map((s) => s.value);
}

const PALETTE = ["#f3c9a5", "#bcd6ea", "#eebfd3", "#d9c3a6", "#d9c8ef", "#efe0a0", "#bfe3c8", "#b5e0da"];
export const nextColor = (n: number) => PALETTE[n % PALETTE.length];

export const slugify = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "section";
