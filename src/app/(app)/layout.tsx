import { and, eq, isNull, sql } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { currentBoard, listBoards } from "@/lib/boards";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const u = await requireUser();
  const [[{ n }], all, cur] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, u.id), isNull(notifications.readAt))),
    listBoards(),
    currentBoard(),
  ]);
  return (
    <AppShell isAdmin={(u as { role?: string }).role === "admin"} unread={n} boards={all} currentBoardId={cur.id}>
      {children}
      {modal}
    </AppShell>
  );
}
