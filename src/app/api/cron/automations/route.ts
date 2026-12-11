import { NextResponse } from "next/server";
import { runScheduled } from "@/lib/automations/engine";
import { aiEnabled } from "@/lib/ai";
import { buildAiRead, loadAiRead, saveAiRead } from "@/lib/ai-cache";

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
    const prev = await loadAiRead();
    if (prev && prev.at.slice(0, 10) === new Date().toISOString().slice(0, 10)) ai = "already done today";
    else {
      const r = await buildAiRead();
      if (r.ok) { await saveAiRead(r); ai = "saved"; } else ai = `failed: ${r.error}`;
    }
  }
  return NextResponse.json({ ...result, ai });
}
