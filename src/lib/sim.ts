import "server-only";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { activity, comments, projects, roadmapItems, roadmapItemTasks, taskAssignees, taskOptionLinks, taskOptions, tasks, user } from "@/db/schema";
import { emitChange } from "@/lib/automations/engine";
import { snapshotTask } from "@/lib/automations/snapshot";

/** Team simulation. Everything it creates is tagged (users `sim_*`, projects "Sim: ...") so wipeSimulation() can remove it. */
const DAY = 86400000;
export const SIM_DAYS = 730; // two years ending today
const PRODUCT = ["Login page redesign", "Export to CSV", "Onboarding emails", "Pricing page copy", "Push opt-in", "Partner landing page", "Weekly report automation", "Referral campaign", "Checkout UX test", "Settings cleanup", "Search relevance", "Invoice PDF", "Dark mode", "SSO rollout", "Audit log"];
const TICKETS = ["SendPIN Issue", "VerifyPIN Issue", "Callback timeout", "Billing mismatch", "Portal login error"];
const OPS = ["Orange", "Ooredoo", "Vodafone", "Zain", "Etisalat"];
const COMMENTS = ["Looking into it.", "Blocked on a reply from the partner.", "Fixed in staging, please verify.", "Can we reprioritise this?", "Reproduced on Android only.", "Needs design review.", "Customer confirmed the fix.", "Pushing to next sprint.", "Added logs, will watch overnight."];

// Deterministic per-day randomness so a chunk can be re-run.
function rng(seed: number) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)];
  return { rnd, int, pick };
}

const PM = "sim_pm";
const SIM_MEMBERS = ["sim_m0", "sim_m1", "sim_m2", "sim_m3", "sim_m4"];
const NAMES = ["Sim Ashmawy", "Sim ElSawaf", "Sim Mostafa", "Sim Ahmed", "Sim Mahmoud"];

export async function simSetup() {
  await db.insert(user).values([{ id: PM, name: "Sim PM", email: "sim_pm@sim.invalid", emailVerified: false, role: "member" as const },
    ...SIM_MEMBERS.map((id, i) => ({ id, name: NAMES[i], email: `${id}@sim.invalid`, emailVerified: false, role: "member" as const }))]).onConflictDoNothing();
  const have = await db.select({ id: projects.id, name: projects.name }).from(projects).where(sql`${projects.name} like 'Sim: %'`);
  const ensure = async (name: string) => have.find((p) => p.name === name)?.id ?? (await db.insert(projects).values({ name, createdBy: PM }).returning({ id: projects.id }))[0].id;
  return { p1: await ensure("Sim: Website relaunch"), p2: await ensure("Sim: Agent support") };
}

/** Simulate days [from, to) of a SIM_DAYS-day year ending today. */
export async function simulateDays(from: number, to: number) {
  const { p1, p2 } = await simSetup();
  // Real signed-up people (e.g. the admin) join the team too, so My tasks is not empty.
  const real = await db.select({ id: user.id }).from(user).where(sql`${user.id} not like 'sim\\_%' and ${user.id} not like 'ph\\_%'`);
  const MEMBERS = [...SIM_MEMBERS, ...real.map((r) => r.id)];
  const opts = await db.select().from(taskOptions);
  const of = (k: string) => opts.filter((o) => o.kind === k);
  const end = Date.now();
  const start = end - (SIM_DAYS - 1) * DAY;
  const out = { created: 0, subtasks: 0, comments: 0, completed: 0, moves: 0, reopened: 0, meetings: 0, closed: 0, toUat: 0 };

  async function setState(id: string, patch: { status?: "not_started" | "in_progress" | "done"; section?: string | null }, at: number, actor: string, label: string) {
    const before = await snapshotTask(id);
    const set: Record<string, unknown> = { updatedAt: new Date(at), ...patch };
    if (patch.status) set.completedAt = patch.status === "done" ? new Date(at) : null;
    await db.update(tasks).set(set as never).where(eq(tasks.id, id));
    await db.insert(activity).values({ taskId: id, userId: actor, action: label, createdAt: new Date(at) });
    const after = await snapshotTask(id);
    if (before && after) await emitChange(before, after, { actorId: actor });
    await db.update(tasks).set({ updatedAt: new Date(at) }).where(eq(tasks.id, id));
    out.moves++;
    return snapshotTask(id);
  }

  for (let d = from; d < to; d++) {
    const R = rng(1000 + d);
    const { rnd, int, pick } = R;
    const dayStart = start + d * DAY;
    const wd = new Date(dayStart).getUTCDay();
    const n = wd === 5 || wd === 6 ? int(0, 3) : int(18, 28);
    const addTask = async (title: string, desc: string | null, section: string | null, assignee: string, collabs: string[], at: number, due: number | null, parentId: string | null, project: string) => {
      const [{ id }] = await db.insert(tasks).values({
        title, description: desc, section: section as never, priority: pick(["low", "medium", "high"]), dueEnd: due ? new Date(due).toISOString().slice(0, 10) : null,
        projectId: project, parentId, position: at, createdBy: PM, createdAt: new Date(at), updatedAt: new Date(at),
      }).returning({ id: tasks.id });
      await db.insert(taskAssignees).values([{ taskId: id, userId: assignee, role: "assignee" as const }, ...collabs.map((u) => ({ taskId: id, userId: u, role: "collaborator" as const }))]).onConflictDoNothing();
      const links = [pick(of("label")), ...(rnd() < 0.6 ? [pick(of("region"))] : []), pick(of("weight"))];
      await db.insert(taskOptionLinks).values(links.map((o) => ({ taskId: id, optionId: o.id }))).onConflictDoNothing();
      out.created++;
      return id;
    };
    const comment = async (taskId: string, at: number) => {
      await db.insert(comments).values({ taskId, userId: pick([...MEMBERS, PM]), body: pick(COMMENTS), createdAt: new Date(at) });
      out.comments++;
    };

    for (let i = 0; i < n; i++) {
      const at = dayStart + int(8, 17) * 3600000 + int(0, 59) * 60000;
      const kind = rnd() < 0.4 ? "ticket" : "product";
      const title = kind === "ticket" ? `Agent ${pick(["Mobile Arts", "Mobihits", "Hubspot"])} - ${pick(TICKETS)} - ${pick(["Critical", "Major"])} - ${pick(OPS)}` : `${pick(PRODUCT)} #${d}-${i}`;
      const due = rnd() < 0.85 ? at + int(2, 14) * DAY : null;
      const section = kind === "ticket" ? "tech_issues" : pick(["product_backlog", "sprint_backlog", "sprint_backlog", null] as const);
      const id = await addTask(title, rnd() < 0.5 ? "Scope, owner and acceptance criteria.\n".repeat(int(1, 4)) : null, section, pick(MEMBERS), rnd() < 0.5 ? [pick(MEMBERS)] : [], at, due, null, kind === "ticket" ? p2 : p1);
      if (kind === "product" && rnd() < 0.4) for (let s = 0; s < int(1, 3); s++) { await addTask(`${title} - step ${s + 1}`, null, section, pick(MEMBERS), [], at + 60000, due, id, p1); out.subtasks++; }
      for (let c = 0; c < (rnd() < 0.45 ? int(1, 3) : 0); c++) await comment(id, at + int(1, 48) * 3600000);
    }

    // members work through their open tasks
    const dayEnd = dayStart + 19 * 3600000;
    const open = await db.select({ id: tasks.id, status: tasks.status, section: tasks.section, createdAt: tasks.createdAt, assignee: sql<string>`(select user_id from task_assignees where task_id = tasks.id and role = 'assignee' limit 1)` })
      .from(tasks).where(and(isNull(tasks.parentId), ne(tasks.status, "done"), eq(tasks.createdBy, PM)));
    for (const t of open) {
      if (t.createdAt.getTime() > dayEnd) continue;
      const ticket = t.section === "tech_issues";
      const age = (dayEnd - t.createdAt.getTime()) / DAY;
      if (t.status === "not_started" && rnd() < (ticket ? 0.6 : 0.3)) await setState(t.id, { status: "in_progress", section: "in_progress" }, dayEnd, t.assignee ?? PM, "moved to In Progress");
      else if (t.status === "in_progress" && age > 0.5 && rnd() < (ticket ? 0.5 : 0.3)) {
        const secBefore = t.section;
        const fin = await setState(t.id, { status: "done" }, dayEnd, t.assignee ?? PM, "marked done");
        out.completed++;
        if (fin?.section === "uat" && ["sprint_backlog", "product_backlog", "in_progress"].includes(secBefore ?? "")) out.toUat++;
      }
      if (rnd() < 0.04) await comment(t.id, dayEnd);
    }

    // weekly team meeting (Sunday): review UAT, close or reopen, plan backlog, park stale items
    if (wd === 0) {
      out.meetings++;
      const at = dayStart + 11 * 3600000;
      const review = await db.select({ id: tasks.id, section: tasks.section, status: tasks.status, createdAt: tasks.createdAt }).from(tasks)
        .where(and(isNull(tasks.parentId), eq(tasks.createdBy, PM), sql`(${tasks.section} = 'uat' or (${tasks.status} = 'not_started' and ${tasks.section} in ('product_backlog') and ${tasks.createdAt} < ${new Date(at - 10 * DAY)}) or (${tasks.status} = 'not_started' and ${tasks.createdAt} < ${new Date(at - 40 * DAY)}))`));
      for (const t of review) {
        const r = rnd();
        if (t.section === "uat") {
          if (r < 0.6) { await setState(t.id, { section: "closed_weekly_meeting" }, at, PM, "weekly meeting: closed"); out.closed++; }
          else if (r < 0.7) { await setState(t.id, { status: "not_started", section: "sprint_backlog" }, at, PM, "weekly meeting: reopened"); await comment(t.id, at); out.reopened++; }
        } else if (t.section === "product_backlog" && r < 0.2) await setState(t.id, { section: "sprint_backlog" }, at, PM, "weekly meeting: into sprint");
        else if (r < 0.1) await setState(t.id, { section: "hold" }, at, PM, "weekly meeting: on hold");
      }
    }
  }
  // sub-tasks of finished parents are finished
  await db.execute(sql`update tasks c set status='done', completed_at=p.completed_at from tasks p where c.parent_id=p.id and p.status='done' and c.status<>'done' and c.created_by='sim_pm' and p.created_by='sim_pm'`);
  return out;
}

/** Roadmap items per calendar quarter for each sim project, linked to the tasks created then. */
export async function simRoadmap() {
  const { p1, p2 } = await simSetup();
  const now = new Date();
  const y0 = new Date(now.getTime() - (SIM_DAYS - 1) * DAY).getUTCFullYear();
  const curQ = Math.floor(now.getUTCMonth() / 3) + 1;
  for (const [pid, pname] of [[p1, "Website relaunch"], [p2, "Agent support"]] as const) {
    for (let year = y0; year <= now.getUTCFullYear(); year++) {
      for (let qn = 1; qn <= 4; qn++) {
        const from = new Date(Date.UTC(year, (qn - 1) * 3, 1)), to = new Date(Date.UTC(year, qn * 3, 1));
        const t = await db.select({ id: tasks.id }).from(tasks)
          .where(and(eq(tasks.projectId, pid), isNull(tasks.parentId), sql`${tasks.createdAt} >= ${from} and ${tasks.createdAt} < ${to}`)).orderBy(sql`random()`).limit(40);
        if (!t.length) continue;
        const past = to <= now, current = from <= now && now < to;
        const [item] = await db.insert(roadmapItems).values({
          projectId: pid, title: `Sim ${pname}: Q${qn} ${year} goals`, periodType: "quarter", year, period: qn,
          status: past ? "done" : current && qn === curQ ? "active" : "planned", createdBy: PM,
        }).returning();
        await db.insert(roadmapItemTasks).values(t.map((x) => ({ itemId: item.id, taskId: x.id }))).onConflictDoNothing();
      }
    }
  }
}

/** Remove only simulation data (tasks created by sim users, sim projects, sim roadmap, sim users). */
export async function wipeSimulation() {
  const sims = await db.select({ id: projects.id }).from(projects).where(sql`${projects.name} like 'Sim: %'`);
  const pids = sims.map((p) => p.id);
  if (pids.length) await db.delete(roadmapItems).where(inArray(roadmapItems.projectId, pids));
  await db.delete(tasks).where(eq(tasks.createdBy, PM));
  if (pids.length) await db.delete(projects).where(inArray(projects.id, pids));
  await db.delete(user).where(sql`${user.id} like 'sim\\_%'`);
}
