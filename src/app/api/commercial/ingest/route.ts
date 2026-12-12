import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { parseCommercial, saveCommercial } from "@/lib/commercial";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// The dashboard helper POSTs daily figures here with `Authorization: Bearer $COMMERCIAL_INGEST_TOKEN`.
// Off until that env var is set. Body: the dashboard history JSON ({start, net[], ...}) or {days: [{day, net, ...}]}.
export async function POST(req: Request) {
  const token = process.env.COMMERCIAL_INGEST_TOKEN;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!token || token.length < 20 || !same(got, token)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 5_000_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  try {
    const rows = parseCommercial(await req.json());
    const saved = await saveCommercial(rows);
    return NextResponse.json({ ok: true, saved, from: rows[0]?.day ?? null, to: rows.at(-1)?.day ?? null });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "bad request" }, { status: 400 });
  }
}
