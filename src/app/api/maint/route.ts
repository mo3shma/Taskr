import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

// TEMPORARY one-off maintenance endpoint (wipe + Notion re-import), guarded by MAINT_SECRET. Remove after use.
export const maxDuration = 60;
export const dynamic = "force-dynamic";
const KEY = "maint_import";

const ok = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const rowsOf = (r: unknown) => ((r as { rows?: Record<string, unknown>[] }).rows ?? (r as Record<string, unknown>[]));
const put = async (v: unknown) => { const value = JSON.stringify(v); await db.insert(appSettings).values({ key: KEY, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } }); };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const secret = process.env.MAINT_SECRET ?? "";
  if (!secret || secret.length < 20 || !ok(url.searchParams.get("k") ?? "", secret)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const op = url.searchParams.get("op") ?? "report";

  if (op === "wipe") {
    // No new backup: the real 513-task backup already exists, and the current data is simulation. Batched so it fits the time limit; call again until remaining is 0.
    const t0 = Date.now();
    await db.execute(sql`delete from roadmap_items`);
    await db.execute(sql`delete from roadmap_suggestions`);
    await db.execute(sql`delete from roadmap_notes`);
    await db.execute(sql`delete from automation_runs`);
    await db.execute(sql`delete from notifications`);
    let remaining = 1;
    while (Date.now() - t0 < 40000) {
      await db.execute(sql`delete from tasks where id in (select id from tasks limit 1500)`);
      remaining = Number(rowsOf(await db.execute(sql`select count(*)::int n from tasks`))[0].n);
      if (!remaining) break;
    }
    if (remaining) return NextResponse.json({ done: false, remaining });
    await db.execute(sql`delete from projects`);
    await db.execute(sql`delete from placeholder_claims`);
    await db.execute(sql`delete from "user" where id like 'sim\\_%' or id like 'ph\\_%'`);
    await db.execute(sql`delete from app_settings where key in ('ai_read','maint_progress','maint_import')`);
    await db.execute(sql`update automations set run_count = 0, last_run_at = null`);
    return NextResponse.json({ done: true, report: await report() });
  }

  if (op === "import") {
    const [admin] = rowsOf(await db.execute(sql`select id from "user" where role = 'admin' order by created_at asc limit 1`)) as { id: string }[];
    if (!admin) return NextResponse.json({ error: "no admin" }, { status: 400 });
    await put({ state: "running", startedAt: new Date().toISOString() });
    after(async () => {
      try {
        const { importFromNotion } = await import("@/lib/notion-import");
        const r = await importFromNotion(admin.id);
        await put({ state: "done", result: r, finishedAt: new Date().toISOString() });
      } catch (e) {
        await put({ state: "error", error: e instanceof Error ? e.message.slice(0, 300) : String(e) });
      }
    });
    return NextResponse.json({ started: true });
  }

  if (op === "status") {
    const [r] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
    return NextResponse.json(r ? JSON.parse(r.value) : null);
  }

  return NextResponse.json(await report());
}

async function report() {
  const q = async (s: string) => rowsOf(await db.execute(sql.raw(s)));
  return {
    tasks: (await q(`select count(*)::int n, count(*) filter (where parent_id is null)::int top, count(*) filter (where parent_id is not null)::int subs, count(*) filter (where status='done')::int done, count(*) filter (where notion_page_id is not null)::int notion from tasks`))[0],
    sections: await q(`select coalesce(section::text,'none') section, count(*)::int n from tasks where parent_id is null group by 1 order by 2 desc`),
    users: await q(`select count(*) filter (where id like 'sim\\_%')::int sim, count(*) filter (where id like 'ph\\_%')::int placeholders, count(*) filter (where id not like 'sim\\_%' and id not like 'ph\\_%')::int real, count(*) filter (where role='admin')::int admins from "user"`),
    other: (await q(`select (select count(*) from projects)::int projects, (select count(*) from comments)::int comments, (select count(*) from attachments)::int links, (select count(*) from task_assignees)::int assignments, (select count(*) from task_options)::int options, (select count(*) from automations)::int automations, (select count(*) from maintenance_backups)::int backups, (select count(*) from invites)::int invites`))[0],
  };
}
