"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireAdmin } from "@/lib/session";
import { SIM_DAYS, simRoadmap, simulateDays, wipeSimulation } from "@/lib/sim";

/** Deletes every task (and sub-tasks, comments, links, activity) and roadmap. Keeps users, sections, options, automations, board order. */
export async function wipeAllTasks(fd: FormData): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  if (String(fd.get("confirm")) !== "DELETE ALL TASKS") return { ok: false, text: "Type DELETE ALL TASKS exactly to confirm." };
  const res = await db.execute(sql`select count(*)::int n from tasks`);
  const n = ((res as unknown as { rows?: { n: number }[] }).rows ?? (res as unknown as { n: number }[]))[0]?.n ?? 0;
  await db.execute(sql`delete from roadmap_items`);
  await db.execute(sql`delete from roadmap_suggestions`);
  await db.execute(sql`delete from roadmap_notes`);
  await db.execute(sql`delete from automation_runs`);
  await db.execute(sql`delete from notifications`);
  await db.execute(sql`delete from tasks where parent_id is not null`);
  await db.execute(sql`delete from tasks`);
  await db.execute(sql`update automations set run_count = 0, last_run_at = null`);
  revalidatePath("/", "layout");
  return { ok: true, text: `Deleted ${n} tasks. Sections, automations and users are untouched.` };
}

export async function simChunk(from: number, to: number): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  const f = Math.max(0, Math.floor(from)), t = Math.min(SIM_DAYS, Math.floor(to));
  const r = await simulateDays(f, t);
  if (t >= SIM_DAYS) await simRoadmap();
  revalidatePath("/", "layout");
  return { ok: true, text: `days ${f}-${t}: ${r.created} tasks, ${r.comments} comments, ${r.completed} completed, ${r.toUat} moved to UAT by automation, ${r.reopened} reopened` };
}

export async function wipeSim(): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  await wipeSimulation();
  revalidatePath("/", "layout");
  return { ok: true, text: "Simulation data removed." };
}
