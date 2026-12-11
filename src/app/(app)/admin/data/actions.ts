"use server";

import { revalidatePath } from "next/cache";
import { wipeAllTasksNow } from "@/lib/maint";
import { requireAdmin } from "@/lib/session";
import { SIM_DAYS, simRoadmap, simulateDays, wipeSimulation } from "@/lib/sim";

/** Deletes every task (and sub-tasks, comments, links, activity) and roadmap. Keeps users, sections, options, automations, board order. */
export async function wipeAllTasks(fd: FormData): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  if (String(fd.get("confirm")) !== "DELETE ALL TASKS") return { ok: false, text: "Type DELETE ALL TASKS exactly to confirm." };
  const n = await wipeAllTasksNow();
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
