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
