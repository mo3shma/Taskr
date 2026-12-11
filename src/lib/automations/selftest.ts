import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { automationRuns, automations, tasks } from "@/db/schema";
import { emitChange, evalConditions, runOne } from "./engine";
import { snapshotTask, today } from "./snapshot";
import type { Action, Conditions, Trigger } from "./types";

type Auto = typeof automations.$inferSelect;
const SAFE = new Set(["set_field", "move_section", "clear_field"]);

/**
 * Self-test before an automation may go live.
 * Safe rules (field-change/complete triggers whose actions only edit the task) are tested for real:
 * a scratch task is created, changed, the real engine reacts, the result is checked, and the scratch task is deleted.
 * Anything else (notifications, email, webhooks, AI) is checked as a dry run on a scratch task so nothing is sent.
 */
export async function selfTest(a: Auto): Promise<{ ok: boolean; lines: string[] }> {
  const lines: string[] = [];
  const trig = a.trigger as Trigger;
  const conds = a.conditions as Conditions;
  const acts = a.actions as Action[];
  const real = acts.length > 0 && acts.every((x) => SAFE.has(x.type)) && (trig.type === "task_completed" || (trig.type === "field_changed" && !!trig.to && ["status", "section", "priority", "taskType"].includes(trig.field)));

  const fields: Record<string, string> = {};
  const eqRules = conds.rules.filter((r) => r.cmp === "eq" && r.value && ["section", "status", "priority", "taskType"].includes(r.field));
  for (const r of conds.op === "or" ? eqRules.slice(0, 1) : eqRules) fields[r.field] = r.value!;
  let field = "status", to = "done";
  if (trig.type === "field_changed" && trig.to) { field = trig.field; to = trig.to; }
  const from = field === "status" ? (to === "not_started" ? "in_progress" : "not_started") : null;

  let id: string | null = null;
  try {
    const base: Record<string, unknown> = { title: `[Self-test] ${a.name}`.slice(0, 120), ...(a.boardId ? { boardId: a.boardId } : {}), ...fields };
    const start = field === "status" ? from : field === "section" ? null : to === "medium" ? "high" : "medium";
    base[field] = start;
    const [t] = await db.insert(tasks).values(base as typeof tasks.$inferInsert).returning({ id: tasks.id });
    id = t.id;
    const before = await snapshotTask(id);
    if (!before) throw new Error("scratch task missing");
    lines.push(`Created a scratch task (${[...Object.entries(fields)].map(([k, v]) => `${k}=${v}`).join(", ") || "defaults"}).`);

    if (!real) {
      const r = await runOne(a, before, { dry: true });
      lines.push(...r.steps.map((s) => `Dry run: ${s}`));
      const ok = evalConditions(before, conds) || trig.type !== "field_changed";
      lines.push(ok ? "Dry run completed. Real run will happen only when the trigger fires." : "Conditions can't be satisfied by a scratch task; check them by hand.");
      return { ok, lines };
    }

    await db.update(tasks).set({ [field]: to, ...(field === "status" ? { completedAt: to === "done" ? new Date() : null } : {}) } as Partial<typeof tasks.$inferInsert>).where(eq(tasks.id, id));
    const after = await snapshotTask(id);
    if (!after) throw new Error("scratch task missing");
    lines.push(`Changed ${field}: ${String(start ?? "empty")} → ${to}.`);
    await emitChange(before, after, { actorId: null });
    const final = await snapshotTask(id);
    const [run] = await db.select().from(automationRuns).where(eq(automationRuns.taskId, id));
    lines.push(run ? `Engine ran the rule: ${run.status}.` : "The engine did NOT run the rule.");
    let ok = !!run && run.status === "ok";
    for (const x of acts) {
      const f = x.type === "move_section" ? "section" : (x as { field: string }).field;
      const want = x.type === "clear_field" ? null : x.type === "move_section" ? x.value : (x as { value: string }).value === "today" ? today() : (x as { value: string }).value;
      const got = (final as unknown as Record<string, unknown>)?.[f] ?? null;
      const pass = String(got ?? "") === String(want ?? "");
      lines.push(`${pass ? "✓" : "✗"} ${f} is ${String(got)}, expected ${String(want)}.`);
      if (!pass) ok = false;
    }
    return { ok, lines };
  } catch (e) {
    lines.push(`Error: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, lines };
  } finally {
    if (id) {
      await db.delete(automationRuns).where(eq(automationRuns.taskId, id)).catch(() => {});
      await db.update(automations).set({ runCount: a.runCount, lastRunAt: a.lastRunAt }).where(eq(automations.id, a.id)).catch(() => {});
      await db.delete(tasks).where(eq(tasks.id, id)).catch(() => {});
      lines.push("Scratch task deleted.");
    }
  }
}
