"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { SignOut } from "./sign-out";
import {
  KanbanSquare, List, FolderKanban, Menu, UserRound, CalendarDays, BarChart3, Sparkles, Route, Users, PanelLeftClose, PanelLeftOpen, Sun, Moon, Bell, Zap,
} from "lucide-react";

const nav = [
  { href: "/me", label: "My tasks", icon: UserRound },
  { href: "/board", label: "Board", icon: KanbanSquare },
  { href: "/list", label: "List", icon: List },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/roadmap", label: "Roadmap", icon: Route },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  { href: "/insights", label: "AI insights", icon: Sparkles },
];
const mobileNav = [nav[0], nav[1], nav[2], nav[4]];

const noop = () => () => {};
function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}

const listeners = new Set<() => void>();
function useCollapsed() {
  const value = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => localStorage.getItem("sidebar-collapsed") === "1",
    () => false,
  );
  const toggle = () => {
    localStorage.setItem("sidebar-collapsed", value ? "0" : "1");
    listeners.forEach((l) => l());
  };
  return [value, toggle] as const;
}

export function ThemeToggle({ collapsed }: { collapsed?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button
      className="brut-flat flex min-h-9 w-full items-center gap-3 px-3 text-sm font-semibold"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
      {!collapsed && <span>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}

export function AppShell({ children, isAdmin = false, unread = 0 }: { children: React.ReactNode; isAdmin?: boolean; unread?: number }) {
  const path = usePathname();
  const [collapsed, toggle] = useCollapsed();

  return (
    <div className="flex min-h-dvh">
      <aside
        className={`hidden shrink-0 flex-col gap-4 border-r-2 border-ink bg-card p-3 md:flex ${collapsed ? "w-[72px]" : "w-52"}`}
      >
        <div className="flex items-center justify-between">
          {!collapsed && <span className="px-1 text-2xl font-bold">Taskr</span>}
          <button
            onClick={toggle}
            className="flex size-10 items-center justify-center border-2 border-ink"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-2">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 border-2 px-3 font-bold ${active ? "border-ink bg-accent text-[#111] shadow-[2px_2px_0_0_var(--ink)]" : "border-transparent hover:border-ink"}`}
              >
                <Icon size={20} />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
        <Link href="/notifications" title="Notifications" aria-label="Notifications" className="brut-flat flex min-h-9 items-center gap-3 px-3 text-sm font-semibold">
          <Bell size={20} />{!collapsed && <span>Notifications</span>}
          {unread > 0 && <span className="ml-auto bg-accent px-1.5 text-xs font-bold text-[#111]">{unread > 99 ? "99+" : unread}</span>}
        </Link>
        {isAdmin && (
          <Link href="/automations" title="Automations" aria-label="Automations" className="brut-flat flex min-h-9 items-center gap-3 px-3 text-sm font-semibold">
            <Zap size={20} />{!collapsed && <span>Automations</span>}
          </Link>
        )}
        {isAdmin && (
          <Link href="/admin" title="Users and invites" aria-label="Users and invites" className="brut-flat flex min-h-9 items-center gap-3 px-3 text-sm font-semibold">
            <Users size={20} />{!collapsed && <span>Users</span>}
          </Link>
        )}
        <ThemeToggle collapsed={collapsed} />
        <SignOut collapsed={collapsed} />
      </aside>

      <main className="min-w-0 flex-1 p-4 pb-24 md:p-6 md:pb-8">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t-2 border-ink bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Primary"
      >
        {[...mobileNav, { href: "/menu", label: "Menu", icon: Menu }].map(({ href, label, icon: Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${active ? "bg-accent text-[#111]" : ""}`}
            >
              <Icon size={22} />
              {label}{href === "/menu" && unread > 0 ? ` (${unread})` : ""}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
