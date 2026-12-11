import { NextResponse } from "next/server";
import { runScheduled } from "@/lib/automations/engine";
import { aiEnabled } from "@/lib/ai";
import { buildAiRead, loadAiRead, saveAiRead } from "@/lib/ai-cache";
import { listBoards } from "@/lib/boards";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runScheduled();
  // One AI read per day (free-tier friendly), cached for the Insights page.
  let ai = "off";
  if (aiEnabled()) {
    const out: string[] = [];
    for (const b of (await listBoards()).filter((x) => !x.readOnly)) {
      const prev = await loadAiRead(b.id);
      if (prev && prev.at.slice(0, 10) === new Date().toISOString().slice(0, 10)) { out.push(`${b.slug}: already done today`); continue; }
      const r = await buildAiRead(b.id);
      if (r.ok) { await saveAiRead(b.id, r); out.push(`${b.slug}: saved`); } else out.push(`${b.slug}: failed: ${r.error}`);
    }
    ai = out.join("; ") || "no boards";
  }
  return NextResponse.json({ ...result, ai });
}
