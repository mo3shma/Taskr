import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return <AppShell isAdmin={(u as { role?: string }).role === "admin"}>{children}</AppShell>;
}
