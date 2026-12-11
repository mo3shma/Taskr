import { NextResponse, type NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

export const maxDuration = 60;

// TEMPORARY: runs the Notion sync in batches. Removed right after use.
export async function GET(req: NextRequest) {
  const secret = process.env.MAINT_SECRET;
  if (!secret || req.nextUrl.searchParams.get("k") !== secret) return new NextResponse("not found", { status: 404 });
  const op = req.nextUrl.searchParams.get("op");
  const [admin] = await db.select({ id: user.id }).from(user).where(sql`${user.role} = 'admin' and ${user.id} not like 'ph_%'`).limit(1);
  if (op === "report") {
    const r = await db.execute(sql`select
      (select count(*) from tasks)::int tasks,
      (select count(*) from tasks where project_id is not null)::int with_project,
      (select count(*) from projects)::int projects,
      (select count(*) from comments)::int comments,
      (select count(*) from tasks where notion_synced_at is null and notion_page_id is not null)::int unsynced,
      (select count(*) from tasks where length(coalesce(description,'')) > 0)::int with_text,
      (select count(*) from attachments)::int links`);
    return NextResponse.json(r.rows ?? r);
  }
  const { resetSync, syncNotionBatch } = await import("@/lib/notion-sync");
  if (op === "reset") { await resetSync(); return NextResponse.json({ ok: true }); }
  if (op === "step") {
    const started = Date.now();
    const tot = { processed: 0, bodies: 0, comments: 0, projectLinks: 0, fileLinks: 0, commentsDenied: false, errors: [] as string[], remaining: 0 };
    while (Date.now() - started < 35000) {
      const r = await syncNotionBatch(admin.id, 9);
      tot.processed += r.processed; tot.bodies += r.bodies; tot.comments += r.comments; tot.projectLinks += r.projectLinks;
      tot.fileLinks += r.fileLinks; tot.commentsDenied ||= r.commentsDenied; tot.errors.push(...r.errors.slice(0, 3)); tot.remaining = r.remaining;
      if (r.remaining === 0 || r.processed === 0) break;
    }
    return NextResponse.json(tot);
  }
  return NextResponse.json({ ok: true });
}
