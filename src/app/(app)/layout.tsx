import { and, eq, isNull, sql } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const u = await requireUser();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, u.id), isNull(notifications.readAt)));
  return (
    <AppShell isAdmin={(u as { role?: string }).role === "admin"} unread={n}>
      {children}
      {modal}
    </AppShell>
  );
}
