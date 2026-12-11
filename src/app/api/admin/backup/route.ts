import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { buildBackup } from "@/lib/maint";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Admin-only full backup of task data as JSON (people without password data). */
export async function GET() {
  const s = await getSession();
  if (!s || (s.user as { role?: string }).role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return new NextResponse(JSON.stringify(await buildBackup()), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="taskr-backup-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
