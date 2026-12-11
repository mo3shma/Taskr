import "server-only";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db } from "@/db";
import {
  activity, appSettings, automationRuns, automations, comments, notifications, taskAssignees, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";
import { aiEnabled, aiJson, aiText } from "@/lib/ai";
import { workspaceSnapshot } from "@/lib/ai-context";
import { latestBoardId } from "@/lib/boards";
import { sectionKeysForTask } from "@/lib/sections";
import { snapshotMany, snapshotTask, today, type Snap } from "./snapshot";
import type { Action, Conditions, FieldKey, Rule, Trigger } from "./types";
import { OPTION_FIELDS, PEOPLE_FIELDS, SCALAR_FIELDS } from "./types";

const MAX_DEPTH = 3;
type Auto = typeof automations.$inferSelect;

export type Event = {
  type: Trigger["type"];
  taskId: string | null;
  field?: FieldKey;
  added?: string[]; // newly added values (arrays) or [newValue] (scalars)
  chain: string[]; // automation ids that led to this event (loop protection)
  depth: number;
  actorId?: string | null;
};

// ---------- conditions ----------
function valueOf(s: Snap, field: string): string | string[] | number | boolean | null {
  return (s as unknown as Record<string, string | string[] | number | boolean | null>)[field] ?? null;
}

export function evalRule(s: Snap, r: Rule): boolean {
  const v = valueOf(s, r.field);
  const target = (r.value ?? "").trim();
  const arr = Array.isArray(v) ? v : null;
  switch (r.cmp) {
    case "empty": return arr ? arr.length === 0 : v === null || v === "" || v === false;
    case "not_empty": return arr ? arr.length > 0 : !(v === null || v === "" || v === false);
    case "eq":
      if (arr) return arr.some((x) => x.toLowerCase() === target.toLowerCase());
      return String(v ?? "").toLowerCase() === target.toLowerCase();
    case "neq":
      if (arr) return !arr.some((x) => x.toLowerCase() === target.toLowerCase());
      return String(v ?? "").toLowerCase() !== target.toLowerCase();
    case "contains":
      if (arr) return arr.some((x) => x.toLowerCase().includes(target.toLowerCase()));
      return String(v ?? "").toLowerCase().includes(target.toLowerCase());
    case "lt": return v !== null && !Array.isArray(v) && Number(v) < Number(target);
    case "gt": return v !== null && !Array.isArray(v) && Number(v) > Number(target);
  }
}

export function evalConditions(s: Snap, c: Conditions | null | undefined): boolean {
  if (c?.all?.length && !c.all.every((r) => evalRule(s, r))) return false;
  const rules = c?.rules ?? [];
  if (!rules.length) return true;
  return c!.op === "or" ? rules.some((r) => evalRule(s, r)) : rules.every((r) => evalRule(s, r));
}

// ---------- events ----------
function diff(before: Snap | null, after: Snap): { field: FieldKey; added: string[] }[] {
  const out: { field: FieldKey; added: string[] }[] = [];
  for (const f of SCALAR_FIELDS) {
    const b = before ? (before as unknown as Record<string, unknown>)[f] : undefined;
    const a = (after as unknown as Record<string, unknown>)[f];
    if (before && b !== a) out.push({ field: f, added: a == null ? [] : [String(a)] });
  }
  for (const f of [...PEOPLE_FIELDS, ...OPTION_FIELDS]) {
    const b = before ? (before[f] as string[]) : [];
    const a = after[f] as string[];
    const added = a.filter((x) => !b.includes(x));
    const removed = b.filter((x) => !a.includes(x));
    if (before && (added.length || removed.length)) out.push({ field: f, added });
  }
  return out;
}

/** Fire the right events after a task was created or changed. Never throws. */
export async function emitChange(before: Snap | null, after: Snap, opts: { actorId?: string | null; chain?: string[]; depth?: number } = {}) {
  const base = { taskId: after.id, chain: opts.chain ?? [], depth: opts.depth ?? 0, actorId: opts.actorId };
  try {
    // A parent's section change (drag, edit, automation, meeting) carries its sub-tasks along. Silent: no events for the children.
    if (before && !after.parentId && before.section !== after.section) {
      await db.update(tasks).set({ section: after.section as never, updatedAt: new Date() }).where(eq(tasks.parentId, after.id));
    }
    if (!before) await fire({ ...base, type: "task_created" });
    for (const d of diff(before, after)) await fire({ ...base, type: "field_changed", field: d.field, added: d.added });
    if (before && before.status !== "done" && after.status === "done") await fire({ ...base, type: "task_completed" });
    if (after.parentId && before && before.status !== "done" && after.status === "done") await emitSubtasksDone(after.parentId, base);
  } catch (e) {
    console.error("automation emit failed", e);
  }
}

async function emitSubtasksDone(parentId: string, base: Omit<Event, "type" | "taskId">) {
  const p = await snapshotTask(parentId);
  if (p && p.subtaskCount > 0 && p.subtaskDone === p.subtaskCount) await fire({ ...base, type: "subtasks_done", taskId: parentId });
}

export async function emitSimple(type: "comment_added" | "subtasks_done", taskId: string, actorId?: string | null) {
  try { await fire({ type, taskId, chain: [], depth: 0, actorId }); } catch (e) { console.error("automation emit failed", e); }
}

export async function emitParentCheck(childId: string, actorId?: string | null) {
  try {
    const c = await snapshotTask(childId);
    if (c?.parentId && c.status === "done") await emitSubtasksDone(c.parentId, { chain: [], depth: 0, actorId });
  } catch (e) { console.error("automation emit failed", e); }
}

function triggerMatches(t: Trigger, e: Event): boolean {
  if (t.type !== e.type) return false;
  if (t.type === "field_changed") {
    if (t.field !== e.field) return false;
    if (t.to && !(e.added ?? []).some((x) => x.toLowerCase() === t.to!.toLowerCase())) return false;
  }
  return true;
}

async function fire(e: Event) {
  if (e.depth > MAX_DEPTH || !e.taskId) return;
  const list = await db.select().from(automations).where(eq(automations.enabled, true));
  const [tb] = await db.select({ b: tasks.boardId }).from(tasks).where(eq(tasks.id, e.taskId));
  const hits = list.filter((a) => !e.chain.includes(a.id) && (!a.boardId || a.boardId === tb?.b) && triggerMatches(a.trigger as Trigger, e));
  if (!hits.length) return;
  const snap = await snapshotTask(e.taskId);
  if (!snap) return;
  for (const a of hits) await runOne(a, snap, { event: e, dry: false });
}

// ---------- running ----------
export type StepLog = string;

export async function runOne(a: Auto, snap: Snap | null, ctx: { event?: Event; dry: boolean }): Promise<{ status: string; steps: StepLog[] }> {
  const conds = a.conditions as Conditions;
  const dry = ctx.dry;
  const log = async (status: string, steps: StepLog[]) => {
    await db.insert(automationRuns).values({ automationId: a.id, taskId: snap?.id ?? null, status: dry ? "dry" : status, detail: steps.join("\n").slice(0, 4000) });
    if (!dry && status === "ok") await db.update(automations).set({ runCount: sql`${automations.runCount} + 1`, lastRunAt: new Date() }).where(eq(automations.id, a.id));
    return { status: dry ? "dry" : status, steps };
  };
  if (snap && !evalConditions(snap, conds)) {
    return dry ? { status: "dry", steps: ["Conditions not met: nothing would happen."] } : { status: "skipped", steps: [] };
  }
  if (!dry && snap) {
    // loop guard: no more than 3 runs of the same automation on the same task within a minute
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(automationRuns)
      .where(and(eq(automationRuns.automationId, a.id), eq(automationRuns.taskId, snap.id), eq(automationRuns.status, "ok"), gte(automationRuns.createdAt, new Date(Date.now() - 60000))));
    if (n >= 3) return log("skipped", ["Loop guard: ran 3 times in the last minute on this task."]);
  }
  const steps: StepLog[] = [];
  let current = snap;
  try {
    for (const act of a.actions as Action[]) {
      const r = await execAction(act, current, { auto: a, dry, event: ctx.event });
      steps.push(r.line);
      if (r.snap) current = r.snap;
    }
    return log("ok", steps);
  } catch (err) {
    steps.push(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return log("error", steps);
  }
}

const tpl = (s: string, t: Snap | null) =>
  s.replace(/\{\{\s*(title|section|status|due|priority|link)\s*\}\}/g, (_, k) => {
    if (!t) return "";
    if (k === "link") return `${process.env.BETTER_AUTH_URL ?? ""}/tasks/${t.id}`;
    if (k === "due") return t.dueEnd ?? "no due date";
    return String((t as unknown as Record<string, unknown>)[k] ?? "");
  });

async function recipients(to: string, t: Snap | null): Promise<string[]> {
  if (to === "assignees") return t?.assignee ?? [];
  if (to === "collaborators") return t?.collaborator ?? [];
  if (to === "everyone_on_task") return [...(t?.assignee ?? []), ...(t?.collaborator ?? [])];
  if (to === "creator") return t?.createdBy ? [t.createdBy] : [];
  if (to === "admins") return (await db.select({ id: user.id }).from(user).where(eq(user.role, "admin"))).map((r) => r.id);
  if (to.startsWith("user:")) return [to.slice(5)];
  return [];
}

async function userByName(name: string): Promise<string | null> {
  const n = name.trim().toLowerCase();
  const rows = await db.select({ id: user.id, name: user.name }).from(user);
  const hit = rows.filter((r) => r.name.toLowerCase() === n);
  // prefer real accounts over imported placeholders
  return (hit.find((r) => !r.id.startsWith("ph_")) ?? hit[0])?.id ?? null;
}

async function isEmailOn() {
  const [s] = await db.select().from(appSettings).where(eq(appSettings.key, "email_enabled"));
  return s?.value === "1" && !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

async function safeWebhook(url: string) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Webhook must be https");
  const host = u.hostname;
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((r) => r.address);
  const bad = (ip: string) => /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1|fc|fd|fe80)/i.test(ip);
  if (!ips.length || ips.some(bad)) throw new Error("Webhook host is not allowed");
}

async function applyPatch(snap: Snap, patch: Record<string, unknown>, auto: Auto, dry: boolean, event?: Event): Promise<Snap> {
  if (dry) return { ...snap, ...(patch as Partial<Snap>) };
  const set: Record<string, unknown> = { ...patch, updatedAt: new Date() };
  if (patch.status === "done") set.completedAt = new Date();
  if (patch.status && patch.status !== "done") set.completedAt = null;
  await db.update(tasks).set(set).where(eq(tasks.id, snap.id));
  await db.insert(activity).values({ taskId: snap.id, userId: null, action: `automation “${auto.name}” changed ${Object.keys(patch).join(", ")}` });
  const after = (await snapshotTask(snap.id))!;
  await emitChange(snap, after, { chain: [...(event?.chain ?? []), auto.id], depth: (event?.depth ?? 0) + 1 });
  return after;
}

async function execAction(act: Action, t: Snap | null, c: { auto: Auto; dry: boolean; event?: Event }): Promise<{ line: string; snap?: Snap }> {
  const { auto, dry, event } = c;
  const need = () => { if (!t) throw new Error("This action needs a task (use “for each matching task”)"); return t; };
  const would = (s: string) => (dry ? `Would ${s}` : s[0].toUpperCase() + s.slice(1));
  switch (act.type) {
    case "set_field": {
      const task = need();
      const map: Record<string, string> = { project: "projectId" };
      const col = map[act.field] ?? act.field;
      if (!["title", "section", "status", "priority", "taskType", "dueStart", "dueEnd", "project"].includes(act.field)) throw new Error(`Cannot set ${act.field}`);
      const raw = act.value === "today" ? today() : act.value;
      const v = act.field === "section" && act.value === "none" ? null : tpl(raw, task);
      const snap = await applyPatch(task, { [col]: v }, auto, dry, event);
      return { line: would(`set ${act.field} to “${v ?? "none"}”`), snap: dry ? { ...task, [act.field]: v } as Snap : snap };
    }
    case "clear_field": {
      const task = need();
      const col = act.field === "project" ? "projectId" : act.field;
      if (!["section", "dueStart", "dueEnd", "project"].includes(act.field)) throw new Error(`Cannot clear ${act.field}`);
      const snap = await applyPatch(task, { [col]: null }, auto, dry, event);
      return { line: would(`clear ${act.field}`), snap };
    }
    case "move_section": {
      const task = need();
      if (act.value !== "none" && !(await sectionKeysForTask(task.id)).includes(act.value)) throw new Error(`Unknown section ${act.value}`);
      const patch: Record<string, unknown> = { section: act.value === "none" ? null : act.value };
      if (act.value === "done") patch.status = "done";
      const snap = await applyPatch(task, patch, auto, dry, event);
      return { line: would(`move to “${act.value}”`), snap };
    }
    case "set_due": {
      const task = need();
      const baseDate = act.from === "due" && task.dueEnd ? Date.parse(task.dueEnd) : Date.parse(today());
      const d = new Date(baseDate + act.days * 86400000).toISOString().slice(0, 10);
      const snap = await applyPatch(task, { dueEnd: d }, auto, dry, event);
      return { line: would(`set due date to ${d}`), snap };
    }
    case "assign": {
      const task = need();
      const uid = act.userId === "creator" ? task.createdBy : act.userId.startsWith("name:") ? await userByName(act.userId.slice(5)) : act.userId;
      if (!uid) return { line: `${dry ? "Would skip" : "Skipped"}: person “${act.userId}” not found` };
      if (!dry) {
        if (act.mode === "set") await db.delete(taskAssignees).where(and(eq(taskAssignees.taskId, task.id), eq(taskAssignees.role, act.role)));
        if (act.mode === "remove") await db.delete(taskAssignees).where(and(eq(taskAssignees.taskId, task.id), eq(taskAssignees.userId, uid)));
        else {
          await db.delete(taskAssignees).where(and(eq(taskAssignees.taskId, task.id), eq(taskAssignees.userId, uid)));
          await db.insert(taskAssignees).values({ taskId: task.id, userId: uid, role: act.role });
        }
        await db.insert(activity).values({ taskId: task.id, userId: null, action: `automation “${auto.name}” ${act.mode} ${act.role}` });
        const after = (await snapshotTask(task.id))!;
        await emitChange(task, after, { chain: [...(event?.chain ?? []), auto.id], depth: (event?.depth ?? 0) + 1 });
        return { line: `${act.mode} ${act.role}`, snap: after };
      }
      return { line: `Would ${act.mode} ${act.role} (${act.userId})` };
    }
    case "option": {
      const task = need();
      if (!dry) {
        const [o] = await db.select().from(taskOptions).where(and(eq(taskOptions.kind, act.kind), eq(taskOptions.name, act.name)));
        const opt = o ?? (act.mode === "add" ? (await db.insert(taskOptions).values({ kind: act.kind, name: act.name }).returning())[0] : null);
        if (opt) {
          if (act.mode === "add") await db.insert(taskOptionLinks).values({ taskId: task.id, optionId: opt.id }).onConflictDoNothing();
          else await db.delete(taskOptionLinks).where(and(eq(taskOptionLinks.taskId, task.id), eq(taskOptionLinks.optionId, opt.id)));
        }
        const after = (await snapshotTask(task.id))!;
        await emitChange(task, after, { chain: [...(event?.chain ?? []), auto.id], depth: (event?.depth ?? 0) + 1 });
        return { line: `${act.mode} ${act.kind} “${act.name}”`, snap: after };
      }
      return { line: `Would ${act.mode} ${act.kind} “${act.name}”` };
    }
    case "comment": {
      const task = need();
      const body = tpl(act.body, task);
      if (!dry) await db.insert(comments).values({ taskId: task.id, userId: null, body: `🤖 ${auto.name}: ${body}` });
      return { line: would(`add comment “${body.slice(0, 80)}”`) };
    }
    case "notify": {
      const ids = await recipients(act.to, t);
      const msg = tpl(act.message, t);
      if (!dry && ids.length) await db.insert(notifications).values([...new Set(ids)].map((userId) => ({ userId, taskId: t?.id ?? null, message: msg.slice(0, 500) })));
      return { line: would(`notify ${ids.length} person(s) (${act.to}): “${msg.slice(0, 80)}”`) };
    }
    case "email": {
      const ids = await recipients(act.to, t);
      const on = await isEmailOn();
      if (dry || !on) return { line: dry ? `Would email ${ids.length} person(s)${on ? "" : " (email is currently disabled)"}` : "Email skipped: sending is not enabled by an admin" };
      const rows = ids.length ? await db.select({ email: user.email }).from(user).where(inArray(user.id, ids)) : [];
      const to = rows.map((r) => r.email).filter((e) => !e.endsWith("@placeholder.invalid"));
      if (!to.length) return { line: "Email skipped: no recipients with a real address" };
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject: tpl(act.subject, t).slice(0, 200), text: tpl(act.body, t).slice(0, 5000) }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Email provider error ${res.status}`);
      return { line: `Emailed ${to.length} person(s)` };
    }
    case "webhook": {
      if (dry) return { line: `Would POST to ${new URL(act.url).hostname}` };
      await safeWebhook(act.url);
      const res = await fetch(act.url, {
        method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ automation: auto.name, task: t ? { id: t.id, title: t.title, section: t.section, status: t.status, dueEnd: t.dueEnd, link: tpl("{{link}}", t) } : null }),
      });
      return { line: `Webhook responded ${res.status}` };
    }
    case "create_subtask": {
      const task = need();
      const title = tpl(act.title, task).slice(0, 300);
      if (!dry) {
        const [row] = await db.insert(tasks).values({ title, parentId: task.id, section: task.section as never, projectId: task.project, position: Date.now(), ...(auto.boardId ? { boardId: auto.boardId } : {}) }).returning({ id: tasks.id });
        await db.insert(activity).values({ taskId: row.id, userId: null, action: `created by automation “${auto.name}”` });
      }
      return { line: would(`create sub-task “${title}”`) };
    }
    case "create_task": {
      const title = tpl(act.title, t).slice(0, 300);
      if (!dry) {
        const [row] = await db.insert(tasks).values({ title, section: (act.section || null) as never, position: Date.now(), projectId: t?.project ?? null, ...(auto.boardId ? { boardId: auto.boardId } : {}) }).returning({ id: tasks.id });
        const who = act.assignee === "same" ? t?.assignee ?? [] : act.assignee ? [act.assignee] : [];
        if (who.length) await db.insert(taskAssignees).values(who.map((userId) => ({ taskId: row.id, userId, role: "assignee" as const })));
        await db.insert(activity).values({ taskId: row.id, userId: null, action: `created by automation “${auto.name}”` });
        const created = (await snapshotTask(row.id))!;
        await emitChange(null, created, { chain: [...(event?.chain ?? []), auto.id], depth: (event?.depth ?? 0) + 1 });
      }
      return { line: would(`create task “${title}”`) };
    }
    case "ai_autofill": {
      const task = need();
      if (!aiEnabled()) return { line: "AI is not configured; skipped" };
      if (dry) return { line: "Would ask AI to fill in section, priority, department, region, weight and tags (only empty ones)" };
      const opts = await db.select().from(taskOptions);
      const by = (k: string) => opts.filter((o) => o.kind === k).map((o) => o.name);
      const s = await aiJson<{ section?: string | null; priority?: string; labels?: string[]; regions?: string[]; weight?: string | null; tags?: string[] }>(
        `You classify tasks. Reply ONLY JSON {"section":string|null,"priority":"low"|"medium"|"high","labels":string[],"regions":string[],"weight":string|null,"tags":string[]}. Use only allowed values.`,
        JSON.stringify({ title: task.title, description: (task.description ?? "").slice(0, 2000), allowed: { section: await sectionKeysForTask(task.id), labels: by("label"), regions: by("region"), weight: by("weight"), tags: by("tag") } }),
      );
      const patch: Record<string, unknown> = {};
      if (!task.section && s.section && (await sectionKeysForTask(task.id)).includes(s.section)) patch.section = s.section;
      if (s.priority && ["low", "medium", "high"].includes(s.priority) && task.priority === "medium") patch.priority = s.priority;
      let cur = task;
      if (Object.keys(patch).length) cur = await applyPatch(task, patch, auto, false, event);
      const add: [string, string[]][] = [["label", s.labels ?? []], ["region", s.regions ?? []], ["weight", s.weight ? [s.weight] : []], ["tag", s.tags ?? []]];
      for (const [kind, names] of add) {
        if ((cur[kind as keyof Snap] as string[]).length) continue; // only fill empty fields
        for (const n of names) {
          const o = opts.find((x) => x.kind === kind && x.name.toLowerCase() === n.toLowerCase());
          if (o) await db.insert(taskOptionLinks).values({ taskId: task.id, optionId: o.id }).onConflictDoNothing();
        }
      }
      return { line: "AI filled empty fields", snap: (await snapshotTask(task.id))! };
    }
    case "ai_summary": {
      const task = need();
      if (!aiEnabled()) return { line: "AI is not configured; skipped" };
      if (dry) return { line: "Would add an AI summary comment" };
      const thread = await db.select({ body: comments.body }).from(comments).where(eq(comments.taskId, task.id)).limit(30);
      const text = await aiText("Summarize this task and its discussion in 3 short bullet points. Use only the data given.", JSON.stringify({ title: task.title, description: (task.description ?? "").slice(0, 3000), comments: thread.map((x) => x.body) }));
      await db.insert(comments).values({ taskId: task.id, userId: null, body: `🤖 AI summary:\n${text.slice(0, 2000)}` });
      return { line: "Added AI summary comment" };
    }
    case "ai_digest": {
      if (!aiEnabled()) return { line: "AI is not configured; skipped" };
      if (dry) return { line: "Would send an AI weekly digest to admins" };
      const text = await aiText("Write a short weekly digest for the team lead: what moved, who is loaded, what is late, 3 focus points. Use only the data.", JSON.stringify(await workspaceSnapshot(await latestBoardId())));
      const ids = await recipients("admins", null);
      if (ids.length) await db.insert(notifications).values(ids.map((userId) => ({ userId, message: `Weekly digest:\n${text.slice(0, 1800)}` })));
      return { line: `Sent digest to ${ids.length} admin(s)` };
    }
  }
}

// ---------- scheduled / daily ----------
export async function runScheduled(opts: { now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const list = await db.select().from(automations).where(eq(automations.enabled, true));
  const out = { ran: 0, skipped: 0, errors: 0 };
  const tally = (s: string) => { if (s === "ok") out.ran++; else if (s === "error") out.errors++; else out.skipped++; };

  for (const a of list) {
    const t = a.trigger as Trigger;
    if (t.type === "overdue" || t.type === "due_soon") {
      const where = t.type === "overdue"
        ? sql`${tasks.dueEnd} < ${today()}`
        : sql`${tasks.dueEnd} between ${today()} and ${new Date(Date.parse(today()) + t.days * 86400000).toISOString().slice(0, 10)}`;
      const rows = await db.select({ id: tasks.id }).from(tasks).where(and(where, a.boardId ? eq(tasks.boardId, a.boardId) : undefined, sql`${tasks.status} <> 'done'`,
        sql`not exists (select 1 from automation_runs r where r.automation_id = ${a.id} and r.task_id = ${tasks.id} and r.status = 'ok')`)).limit(300);
      for (const s of await snapshotMany(rows.map((r) => r.id))) tally((await runOne(a, s, { dry: false, event: { type: t.type, taskId: s.id, chain: [a.id], depth: 1 } })).status);
    } else if (t.type === "schedule") {
      const due = t.every === "daily" || (t.every === "weekly" && now.getUTCDay() === (t.weekday ?? 1)) || (t.every === "monthly" && now.getUTCDate() === (t.day ?? 1));
      if (!due) continue;
      if (t.mode === "once") tally((await runOne(a, null, { dry: false })).status);
      else {
        const rows = await db.select({ id: tasks.id }).from(tasks).where(and(sql`${tasks.status} <> 'done'`, a.boardId ? eq(tasks.boardId, a.boardId) : undefined)).orderBy(sql`${tasks.dueEnd} asc nulls last`).limit(300);
        for (const s of await snapshotMany(rows.map((r) => r.id))) tally((await runOne(a, s, { dry: false, event: { type: "schedule", taskId: s.id, chain: [a.id], depth: 1 } })).status);
      }
    }
  }
  return out;
}
