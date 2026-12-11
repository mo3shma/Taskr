/* One-month team simulation against a LOCAL Postgres. Refuses to run on anything but localhost. */
import { Pool } from "pg";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error("Refusing to run: DATABASE_URL must be local");
const pool = new Pool({ connectionString: url });

let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)];
const DAY = 86400000;

const PRODUCT = ["Login page redesign", "Export to CSV", "Onboarding emails", "Pricing page copy", "Mobile app push opt-in", "Partner landing page", "Weekly report automation", "Referral campaign", "Checkout UX test", "Settings screen cleanup"];
const TICKETS = ["SendPIN Issue", "VerifyPIN Issue", "Callback timeout", "Billing mismatch", "Portal login error"];
const OPS = ["Orange", "Ooredoo", "Vodafone", "Zain", "Etisalat"];

async function main() {
  const c = await pool.connect();
  const q = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => (await c.query(text, params)).rows as T[];
  const users = await q<{ id: string; email: string }>(`select id, email from "user" where email like '%@sim.test' order by email`);
  const pm = users.find((u) => u.email === "pm@sim.test")!;
  const members = users.filter((u) => u.email.startsWith("member"));
  if (!pm || members.length < 5) throw new Error("Create pm@sim.test and member1..5@sim.test first");
  const opts = await q<{ id: string; kind: string; name: string }>(`select id, kind, name from task_options`);
  const of = (k: string) => opts.filter((o) => o.kind === k);
  const [proj1, proj2] = await Promise.all(["Website relaunch", "Agent support"].map(async (n) =>
    (await q<{ id: string }>(`insert into projects(name, created_by) values ($1, $2) returning id`, [n, pm.id]))[0].id));

  type T = { id: string; assignee: string; created: number; due: number | null; status: string; section: string | null; kind: "product" | "ticket" };
  const open: T[] = [];
  let created = 0, subtasks = 0, completed = 0, moves = 0;
  const now = Date.now();
  const start = now - 29 * DAY;
  const t0 = performance.now();

  const insertTask = async (title: string, desc: string | null, section: string | null, assignee: string, collabs: string[], at: number, due: number | null, kind: "product" | "ticket", parentId: string | null) => {
    const labels = kind === "ticket" ? [of("label").find((l) => l.name === "Technical")!, ...(rnd() < 0.5 ? [of("label").find((l) => l.name === "Marketing")!] : [])] : [pick(of("label"))];
    const [{ id }] = await q<{ id: string }>(
      `insert into tasks(title, description, section, status, priority, task_type, due_end, project_id, parent_id, position, created_by, created_at, updated_at, triage)
       values ($1,$2,$3,'not_started',$4,'default',$5,$6,$7,$8,$9,$10,$10,$11) returning id`,
      [title, desc, section, pick(["low", "medium", "high"]), due ? new Date(due).toISOString().slice(0, 10) : null, kind === "ticket" ? proj2 : proj1, parentId, at, pm.id, new Date(at), rnd() < 0.3 ? pick(["inbox", "upcoming"]) : null]);
    await q(`insert into task_assignees values ($1,$2,'assignee')`, [id, assignee]);
    for (const u of collabs) await q(`insert into task_assignees values ($1,$2,'collaborator') on conflict do nothing`, [id, u]);
    const links = [...labels, ...(rnd() < 0.6 ? [pick(of("region"))] : []), pick(of("weight"))];
    for (const o of links) await q(`insert into task_option_links values ($1,$2) on conflict do nothing`, [id, o.id]);
    await q(`insert into activity(task_id, user_id, action, created_at) values ($1,$2,'created',$3)`, [id, pm.id, new Date(at)]);
    created++;
    return id;
  };

  for (let d = 0; d < 30; d++) {
    const dayStart = start + d * DAY;
    const weekday = new Date(dayStart).getUTCDay();
    if (weekday === 5 || weekday === 6) { /* weekend: few tasks */ }
    const n = weekday === 5 || weekday === 6 ? int(0, 2) : int(5, 10);
    // PM creates tasks
    for (let i = 0; i < n; i++) {
      const at = dayStart + int(8, 17) * 3600000 + int(0, 59) * 60000;
      const kind: "product" | "ticket" = rnd() < 0.4 ? "ticket" : "product";
      const assignee = pick(members).id;
      const collabs = rnd() < 0.5 ? [pick(members).id, ...(rnd() < 0.3 ? [pick(members).id] : [])] : [];
      const title = kind === "ticket" ? `Agent ${pick(["Mobile Arts", "Mobihits", "Hubspot"])} - ${pick(TICKETS)} - ${pick(["Critical", "Major"])} - ${pick(["Senegal", "Tunisia", "Egypt"])} - ${pick(OPS)}` : `${pick(PRODUCT)} #${created + 1}`;
      const desc = kind === "ticket" ? `Errors at OTP level\n-------\n{"URL":"https://example.test/digital/SendPin","Body":{"Msisdn":"2217${int(1000000, 9999999)}"}}\n`.repeat(int(1, 4)) : rnd() < 0.5 ? "Scope, owner and acceptance criteria go here.\n".repeat(int(1, 5)) : null;
      const due = rnd() < 0.85 ? at + int(2, 14) * DAY : null;
      const section = kind === "ticket" ? "tech_issues" : pick(["product_backlog", "sprint_backlog", "sprint_backlog", null] as const);
      const id = await insertTask(title, desc, section, assignee, collabs, at, due, kind, null);
      open.push({ id, assignee, created: at, due, status: "not_started", section, kind });
      if (kind === "product" && rnd() < 0.35) {
        for (let s = 0; s < int(1, 3); s++) {
          await insertTask(`${title} - step ${s + 1}`, null, section, pick(members).id, [], at + 60000, due, kind, id);
          subtasks++;
        }
      }
    }
    // Members work through their tasks at end of day
    const dayEnd = dayStart + 19 * 3600000;
    for (const t of open) {
      if (t.status === "done" || t.created > dayEnd) continue;
      const ageDays = (dayEnd - t.created) / DAY;
      if (t.status === "not_started" && rnd() < (t.kind === "ticket" ? 0.7 : 0.35)) {
        await q(`update tasks set status='in_progress', section='in_progress', updated_at=$2 where id=$1`, [t.id, new Date(dayEnd)]);
        await q(`insert into activity(task_id,user_id,action,diff,created_at) values ($1,$2,'moved',$3,$4)`, [t.id, t.assignee, JSON.stringify({ from: t.section, to: "in_progress" }), new Date(dayEnd)]);
        t.status = "in_progress"; t.section = "in_progress"; moves++;
      } else if (t.status === "in_progress" && ageDays > 0.5 && rnd() < (t.kind === "ticket" ? 0.6 : 0.3)) {
        await q(`update tasks set status='done', section=$3, completed_at=$2, updated_at=$2 where id=$1`, [t.id, new Date(dayEnd), t.kind === "ticket" ? "tech_issues" : "done"]);
        await q(`insert into activity(task_id,user_id,action,diff,created_at) values ($1,$2,'moved',$3,$4)`, [t.id, t.assignee, JSON.stringify({ from: "in_progress", to: "done" }), new Date(dayEnd)]);
        t.status = "done"; completed++; moves++;
      }
    }
  }
  // Sub-tasks: complete roughly half of those whose parent is done
  await q(`update tasks c set status='done', completed_at=p.completed_at from tasks p where c.parent_id = p.id and p.status='done' and random() < 0.8`);
  const elapsed = Math.round(performance.now() - t0);
  const [s] = await q(`select count(*)::int total, count(*) filter (where status='done')::int done, count(*) filter (where status<>'done' and due_end < current_date)::int overdue, count(*) filter (where parent_id is not null)::int sub from tasks`);
  console.log(JSON.stringify({ created, subtasks, completed, moves, elapsedMs: elapsed, db: s }));
  c.release(); await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
