import Link from "next/link";
import { CalendarDays, BarChart3, Sparkles, Route, Users, Bell, Zap, UserCog, FolderKanban, TrendingUp } from "lucide-react";
import { SkinToggle, ThemeToggle } from "@/components/app-shell";
import { SignOut } from "@/components/sign-out";
import { requireUser } from "@/lib/session";

export default async function MenuPage() {
  const me = await requireUser();
  const link = "brut-flat flex min-h-10 items-center gap-3 px-3 text-sm font-semibold hover:bg-accent hover:text-[#111]";
  return (
    <div className="grid max-w-sm gap-2">
      <div>
        <h1 className="text-2xl font-bold">Menu</h1>
        <p className="font-mono text-sm text-muted">{me.name} · {(me as { role?: string }).role}</p>
      </div>
      <Link href="/notifications" className={link}><Bell size={20} /> Notifications</Link>
      <Link href="/projects" className={link}><FolderKanban size={20} /> Projects</Link>
      <Link href="/calendar" className={link}><CalendarDays size={20} /> Calendar</Link>
      <Link href="/insights" className={link}><Sparkles size={20} /> AI insights</Link>
      <Link href="/pipeline" className={link}><Route size={20} /> Pipeline</Link>
      <Link href="/stats" className={link}><BarChart3 size={20} /> Stats</Link>
      {(me as { role?: string }).role === "admin" && <Link href="/commercial" className={link}><TrendingUp size={20} /> Commercial</Link>}
      {(me as { role?: string }).role === "admin" && <Link href="/automations" className={link}><Zap size={20} /> Automations</Link>}
      {(me as { role?: string }).role === "admin" && <Link href="/admin" className={link}><Users size={20} /> Users and invites</Link>}
      <Link href="/profile" className={link}><UserCog size={20} /> My profile</Link>
      <ThemeToggle />
      <SkinToggle />
      <SignOut />
    </div>
  );
}
