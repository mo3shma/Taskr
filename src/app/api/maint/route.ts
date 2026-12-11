import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { saveBackupInDb, wipeAllTasksNow } from "@/lib/maint";
import { SIM_DAYS, simRoadmap, simulateDays, wipeSimulation } from "@/lib/sim";

// TEMPORARY one-off maintenance endpoint (wipe + simulate), guarded by MAINT_SECRET. Remove after use.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const KEY = "maint_progress";
const STEP = 5;
type Progress = { state: "running" | "done" | "error"; day: number; total: number; log: string[]; startedAt: string; updatedAt: string; error?: string };

const ok = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
async function load(): Promise<Progress | null> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  return r ? (JSON.parse(r.value) as Progress) : null;
}
async function save(p: Progress) {
  p.updatedAt = new Date().toISOString();
  p.log = p.log.slice(-40);
  const value = JSON.stringify(p);
  await db.insert(appSettings).values({ key: KEY, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const secret = process.env.MAINT_SECRET ?? "";
  if (!secret || !ok(url.searchParams.get("k") ?? "", secret)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const op = url.searchParams.get("op") ?? "status";

  if (op === "status") {
    const p = await load();
    // Self-heal: if a run looks stalled (no progress for 40s), kick the next chunk.
    if (p && p.state === "running" && Date.now() - Date.parse(p.updatedAt) > 40000) { chain(url, p.day); return NextResponse.json({ ...p, log: p.log.slice(-1), kicked: true }); }
    return NextResponse.json(p ? { ...p, log: p.log.slice(-1) } : p);
  }

  if (op === "report") {
    const { sql } = await import("drizzle-orm");
    const { loadInsights } = await import("@/lib/insights-data");
    const { loadRoadmap } = await import("@/lib/roadmap");
    const { workspaceSnapshot } = await import("@/lib/ai-context");
    const rows = async (q: ReturnType<typeof sql>) => { const r = await db.execute(q); return ((r as unknown as { rows?: unknown[] }).rows ?? (r as unknown as unknown[])); };
    const time = async <R,>(f: () => Promise<R>) => { const t = Date.now(); const r = await f(); return { ms: Date.now() - t, r }; };
    const ins = await time(() => loadInsights());
    const rm = await time(() => loadRoadmap(new Date().getUTCFullYear(), null));
    const snap = await time(() => workspaceSnapshot());
    return NextResponse.json({
      counts: (await rows(sql`select count(*)::int tasks, count(*) filter (where parent_id is null)::int top_level, count(*) filter (where parent_id is not null)::int sub, count(*) filter (where status='done')::int done, count(*) filter (where parent_id is null and status<>'done')::int open_top, count(*) filter (where parent_id is null and status<>'done' and due_end < current_date)::int overdue_top, (select count(*)::int from comments) comments, (select count(*)::int from activity) activity, (select count(*)::int from roadmap_items) roadmap_items, (select count(*)::int from automation_runs) automation_runs, (select count(*)::int from maintenance_backups) backups from tasks`))[0],
      sections: await rows(sql`select coalesce(section::text,'none') s, count(*)::int n, count(*) filter (where status='done')::int done from tasks where parent_id is null group by 1 order by 2 desc`),
      doneStuckInTriggerSections: (await rows(sql`select count(*)::int n from tasks where parent_id is null and status='done' and section in ('sprint_backlog','product_backlog','in_progress')`))[0],
      runsByStatus: await rows(sql`select status, count(*)::int n from automation_runs group by 1`),
      automation: await rows(sql`select name, enabled, verified_at is not null verified, run_count from automations`),
      timingsMs: { insights: ins.ms, roadmap: rm.ms, aiSnapshot: snap.ms }, aiSnapshotBytes: JSON.stringify(snap.r).length,
      byYear: await rows(sql`select extract(year from created_at)::int y, count(*)::int n from tasks where parent_id is null group by 1 order by 1`),
    });
  }

  if (op === "start") {
    const b = await saveBackupInDb(`before wipe ${new Date().toISOString()}`);
    await wipeSimulation();
    const deleted = await wipeAllTasksNow();
    const p: Progress = { state: "running", day: 0, total: SIM_DAYS, startedAt: new Date().toISOString(), updatedAt: "", log: [`backup saved (${b.tasks} tasks, ${b.comments} comments); deleted ${deleted} tasks`] };
    await save(p);
    chain(url, 0);
    return NextResponse.json({ started: true, backedUp: b, deleted });
  }

  if (op === "step") {
    const day = Number(url.searchParams.get("d"));
    const p = await load();
    if (!p || p.state !== "running" || p.day !== day) return NextResponse.json({ skipped: true, progress: p });
    try {
      // Several chunks per request (up to ~40s) means fewer chain links to go wrong.
      const t0 = Date.now();
      let cur = day;
      while (cur < SIM_DAYS && (cur === day || Date.now() - t0 < 38000)) {
        const to = Math.min(SIM_DAYS, cur + STEP);
        const r = await simulateDays(cur, to);
        p.day = to;
        p.log.push(`days ${cur}-${to}: ${r.created} tasks, ${r.comments} comments, ${r.completed} done, ${r.toUat} to UAT, ${r.reopened} reopened`);
        cur = to;
        await save(p);
      }
      const to = cur;
      if (to >= SIM_DAYS) { await simRoadmap(); p.state = "done"; p.log.push("roadmap created; finished"); }
      await save(p);
      if (p.state === "running") chain(url, to);
      return NextResponse.json({ ok: true, day: p.day, state: p.state });
    } catch (e) {
      p.state = "error"; p.error = e instanceof Error ? e.message : String(e);
      await save(p);
      return NextResponse.json({ error: p.error }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "unknown op" }, { status: 400 });
}

/** Trigger the next chunk from the server itself once this response is sent. */
function chain(url: URL, d: number) {
  const next = new URL(url.origin + url.pathname);
  next.searchParams.set("k", url.searchParams.get("k") ?? "");
  next.searchParams.set("op", "step");
  next.searchParams.set("d", String(d));
  after(async () => { await fetch(next, { cache: "no-store" }).catch(() => {}); });
}
