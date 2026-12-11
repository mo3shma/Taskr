"use server";

import { revalidatePath } from "next/cache";
import { currentBoardId } from "@/lib/boards";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { appSettings, automations } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { runOne, runScheduled } from "@/lib/automations/engine";
import { snapshotTask } from "@/lib/automations/snapshot";
import { selfTest } from "@/lib/automations/selftest";
import { installTemplates } from "@/lib/automations/templates";

const trig = z.object({ type: z.enum(["task_created", "field_changed", "task_completed", "comment_added", "subtasks_done", "overdue", "due_soon", "schedule"]) }).passthrough();
const cond = z.object({
  op: z.enum(["and", "or"]),
  rules: z.array(z.object({ field: z.string().min(1).max(40), cmp: z.enum(["eq", "neq", "contains", "empty", "not_empty", "lt", "gt"]), value: z.string().max(300).optional() })).max(20),
});
const act = z.array(z.object({ type: z.string().min(1).max(30) }).passthrough()).max(20);

function parse(fd: FormData) {
  const json = (k: string) => JSON.parse(String(fd.get(k) ?? "null"));
  return {
    name: z.string().trim().min(1).max(120).parse(fd.get("name")),
    description: z.string().trim().max(500).parse(fd.get("description") ?? "") || null,
    trigger: trig.parse(json("trigger")),
    conditions: cond.parse(json("conditions")),
    actions: act.parse(json("actions")),
  };
}

export async function saveAutomation(fd: FormData) {
  const admin = await requireAdmin();
  const id = fd.get("id") ? z.uuid().parse(fd.get("id")) : null;
  const v = parse(fd);
  if (id) await db.update(automations).set({ ...v, enabled: false, verifiedAt: null, verifyNote: null, updatedAt: new Date() }).where(eq(automations.id, id));
  else await db.insert(automations).values({ ...v, boardId: await currentBoardId(), enabled: false, createdBy: admin.id });
  revalidatePath("/automations");
  redirect("/automations");
}

async function verify(id: string): Promise<{ ok: boolean; lines: string[] }> {
  const [a] = await db.select().from(automations).where(eq(automations.id, id));
  if (!a) return { ok: false, lines: ["Automation not found"] };
  const r = await selfTest(a);
  await db.update(automations).set({
    verifiedAt: r.ok ? new Date() : null, verifyNote: r.lines.join("\n").slice(0, 2000), ...(r.ok ? {} : { enabled: false }),
  }).where(eq(automations.id, id));
  revalidatePath("/automations");
  return r;
}

/** Turning ON always runs the self-test first; it only goes live if the test passes. */
export async function toggleAutomation(fd: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(fd.get("id"));
  const [a] = await db.select({ enabled: automations.enabled }).from(automations).where(eq(automations.id, id));
  if (!a) return;
  if (a.enabled) await db.update(automations).set({ enabled: false }).where(eq(automations.id, id));
  else {
    const r = await verify(id);
    if (r.ok) await db.update(automations).set({ enabled: true }).where(eq(automations.id, id));
  }
  revalidatePath("/automations");
}

export async function runSelfTest(id: string): Promise<{ text: string }> {
  await requireAdmin();
  const r = await verify(z.uuid().parse(id));
  return { text: `${r.ok ? "PASSED" : "FAILED"}\n${r.lines.join("\n")}` };
}

export async function deleteAutomation(fd: FormData) {
  await requireAdmin();
  await db.delete(automations).where(eq(automations.id, z.uuid().parse(fd.get("id"))));
  revalidatePath("/automations");
  redirect("/automations");
}

export async function installStarters() {
  const admin = await requireAdmin();
  await installTemplates(admin.id, await currentBoardId());
  revalidatePath("/automations");
}

export async function setEmailEnabled(fd: FormData) {
  await requireAdmin();
  const on = fd.get("on") === "1" ? "1" : "0";
  await db.insert(appSettings).values({ key: "email_enabled", value: on }).onConflictDoUpdate({ target: appSettings.key, set: { value: on } });
  revalidatePath("/automations");
}

export async function runScheduledNow(): Promise<{ text: string }> {
  await requireAdmin();
  const r = await runScheduled();
  revalidatePath("/automations");
  return { text: `Ran ${r.ran}, skipped ${r.skipped}, errors ${r.errors}` };
}

/** Dry run: shows what would happen on a task, changes nothing. */
export async function testAutomation(id: string, taskId: string): Promise<{ text: string }> {
  await requireAdmin();
  const [a] = await db.select().from(automations).where(eq(automations.id, z.uuid().parse(id)));
  const snap = await snapshotTask(z.uuid().parse(taskId));
  if (!a || !snap) return { text: "Automation or task not found" };
  const r = await runOne(a, snap, { dry: true });
  return { text: r.steps.join("\n") || "Nothing would happen." };
}
