export {};
/* Multi-user month: 6 real users (pm + member1..5) each act as themselves, IN PARALLEL, through the real automation engine.
   Collisions on purpose: several users complete/move/comment on the same task at the same instant.
   LOCAL Postgres only. Run: DATABASE_URL=postgres://postgres@localhost:5433/taskr_mu npx tsx scripts/multisim.ts */
const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error("Refusing to run: DATABASE_URL must be local");
const DAY = 86400000, DAYS = 30;

async function main() {
  const { db } = await import("@/db");
  const { activity, attachments, comments, taskAssignees, tasks, user, automations } = await import("@/db/schema");
  const { and, eq, isNull, ne, sql } = await import("drizzle-orm");
  const { emitChange } = await import("@/lib/automations/engine");
  const { snapshotTask } = await import("@/lib/automations/snapshot");
  const { installTemplates } = await import("@/lib/automations/templates");
  await installTemplates();
  await db.update(automations).set({ enabled: true, verifiedAt: new Date() });
  const users = await db.select({ id: user.id, name: user.name }).from(user).where(sql`${user.email} like '%@sim.test'`);
  const U = users.map((u) => u.id);
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)];
  const errors: string[] = [];
  const stat = { created: 0, subtasks: 0, comments: 0, tableComments: 0, links: 0, completed: 0, moves: 0, collisions: 0 };
  const guard = async <T,>(label: string, f: () => Promise<T>) => { try { return await f(); } catch (e) { errors.push(`${label}: ${(e as Error).message.slice(0, 160)}`); } };

  const TABLE = "Status of the rollout:\n\n| Item | Owner | State |\n| --- | --- | --- |\n| API | A | done |\n| UI | B | in review |\n\n- next: QA\n- then: **release**";
  const TXT = ["Looking into it.", "Blocked on a reply from the partner.", "Fixed in staging, please verify.", "Needs design review.", "1. check logs\n2. restart\n3. confirm"];

  async function setState(id: string, patch: Record<string, unknown>, actor: string, at: number, label: string) {
    const before = await snapshotTask(id);
    const set: Record<string, unknown> = { updatedAt: new Date(at), ...patch };
    if (patch.status) set.completedAt = patch.status === "done" ? new Date(at) : null;
    await db.update(tasks).set(set as never).where(eq(tasks.id, id));
    await db.insert(activity).values({ taskId: id, userId: actor, action: label, createdAt: new Date(at) });
    const after = await snapshotTask(id);
    if (before && after) await emitChange(before, after, { actorId: actor });
    stat.moves++;
  }
  async function comment(taskId: string, actor: string, at: number) {
    const rich = rnd() < 0.15;
    await db.insert(comments).values({ taskId, userId: actor, body: rich ? TABLE : pick(TXT), createdAt: new Date(at) });
    stat.comments++; if (rich) stat.tableComments++;
  }
  async function link(taskId: string, actor: string, at: number) {
    const host = pick(["docs.google.com", "drive.google.com", "figma.com", "notion.so"]);
    await db.insert(attachments).values({ taskId, url: `https://${host}/d/${int(1000, 9999)}`, name: host, uploadedBy: actor, createdAt: new Date(at) });
    stat.links++;
  }

  async function worker(actor: string, d: number, shared: string[]) {
    const dayStart = Date.now() - (DAYS - d) * DAY;
    const at = () => dayStart + int(8, 17) * 3600000 + int(0, 59) * 60000;
    // create own tasks (+ sub-tasks, comments by others, links)
    for (let i = 0; i < int(3, 5); i++) {
      await guard("create", async () => {
        const t = at();
        const [{ id }] = await db.insert(tasks).values({ title: `T${d}-${actor.slice(0, 3)}-${i} ${pick(["Export", "Login", "Invoice", "Agent ticket", "Report"])}`, section: pick(["sprint_backlog", "product_backlog", "tech_issues", "in_progress"] as const), priority: pick(["low", "medium", "high"] as const), createdBy: actor, createdAt: new Date(t), updatedAt: new Date(t), position: t }).returning({ id: tasks.id });
        stat.created++;
        const buddies = [actor, pick(U)];
        await db.insert(taskAssignees).values(buddies.map((u, k) => ({ taskId: id, userId: u, role: (k === 0 ? "assignee" : "collaborator") as "assignee" | "collaborator" }))).onConflictDoNothing();
        if (rnd() < 0.4) for (let s = 0; s < int(1, 3); s++) { await db.insert(tasks).values({ title: `step ${s + 1}`, parentId: id, section: "sprint_backlog", createdBy: actor, createdAt: new Date(t), position: t }); stat.subtasks++; }
        await comment(id, pick(U), t + 3600000);
        if (rnd() < 0.5) await link(id, actor, t + 7200000);
        if (rnd() < 0.2) shared.push(id);
      });
    }
    // work through tasks I am assigned to or collaborate on
    const mine = await db.select({ id: tasks.id, status: tasks.status, section: tasks.section }).from(tasks)
      .innerJoin(taskAssignees, eq(taskAssignees.taskId, tasks.id)).where(and(eq(taskAssignees.userId, actor), isNull(tasks.parentId), ne(tasks.status, "done")));
    for (const t of mine) {
      await guard("work", async () => {
        const r = rnd();
        if (t.status === "not_started" && r < 0.5) await setState(t.id, { status: "in_progress", section: "in_progress" }, actor, at(), "moved to In Progress");
        else if (t.status === "in_progress" && r < 0.5) await setState(t.id, { status: "done" }, actor, at(), "marked done");
        else if (r < 0.7) await comment(t.id, actor, at());
        else if (r < 0.8) await link(t.id, actor, at());
      });
    }
  }

  const t0 = performance.now();
  for (let d = 0; d < DAYS; d++) {
    const shared: string[] = [];
    await Promise.all(U.map((u) => worker(u, d, shared)));            // everyone at once
    // collisions: ALL users hit the same task simultaneously (complete / move / comment / link)
    for (const id of shared.slice(0, 3)) {
      stat.collisions++;
      await Promise.all(U.map((u, k) => guard("collide", async () => {
        const at = Date.now() - (DAYS - d) * DAY + 18 * 3600000 + k * 1000;
        if (k % 3 === 0) await setState(id, { status: "done" }, u, at, "marked done");
        else if (k % 3 === 1) await setState(id, { section: pick(["sprint_backlog", "in_progress", "hold"]) }, u, at, "moved");
        else { await comment(id, u, at); await link(id, u, at); }
      })));
    }
    // weekly meeting (Sunday): PM closes/reopens UAT items while members keep working
    if (new Date(Date.now() - (DAYS - d) * DAY).getUTCDay() === 0) {
      const uat = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.section, "uat"), isNull(tasks.parentId)));
      await Promise.all(uat.map((t, i) => guard("meeting", () => i % 4 === 0
        ? setState(t.id, { status: "not_started", section: "sprint_backlog" }, U[0], Date.now(), "weekly meeting: reopened")
        : setState(t.id, { section: "closed_weekly_meeting" }, U[0], Date.now(), "weekly meeting: closed"))));
    }
  }
  const secs = Math.round((performance.now() - t0) / 1000);

  // ---- consistency checks ----
  const q = async (s: string) => (await db.execute(sql.raw(s))).rows as Record<string, unknown>[];
  const stuck = await q(`select count(*)::int n from tasks where parent_id is null and status='done' and section in ('sprint_backlog','product_backlog','in_progress')`);
  const orphanSubs = await q(`select count(*)::int n from tasks c join tasks p on p.id=c.parent_id where p.section='uat' and c.section is distinct from 'uat'`);
  const subAlone = await q(`select count(*)::int n from tasks where parent_id is not null and section='uat'`);
  const runs = await q(`select status, count(*)::int n from automation_runs group by status`);
  const dupActs = await q(`select count(*)::int n from (select task_id, action, created_at from activity group by 1,2,3 having count(*)>1) x`);
  const tot = await q(`select (select count(*) from tasks)::int tasks, (select count(*) from comments)::int comments, (select count(*) from attachments)::int links, (select count(*) from comments where body like '%| Item |%')::int tables`);
  console.log(JSON.stringify({ seconds: secs, users: U.length, stat, errors: errors.length, errorSamples: [...new Set(errors)].slice(0, 6), totals: tot[0],
    doneStuckInTriggerSections: stuck[0].n, parentsInUatWithSubsNotInUat: orphanSubs[0].n, subtasksInUatByThemselves: subAlone[0].n, runs, duplicateActivityRows: dupActs[0].n }, null, 1));
  process.exit(0);
}
main();
