"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { SignOut } from "./sign-out";
import { BoardSwitcher, type BoardOpt } from "./board-switcher";
import { Motion } from "./motion";
import {
  KanbanSquare, List, FolderKanban, Menu, UserRound, CalendarDays, BarChart3, Sparkles, Route, Users, PanelLeftClose, PanelLeftOpen, Sun, Moon, Bell, Zap, UserCog, Palette,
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
      className="flex min-h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
      {!collapsed && <span>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}

export function SkinToggle({ collapsed }: { collapsed?: boolean }) {
  const mounted = useMounted();
  const [arpu, setArpu] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.skin === "arpu");
  const on = mounted && arpu;
  return (
    <button
      className="flex min-h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent"
      onClick={() => {
        const next = !on;
        setArpu(next);
        localStorage.setItem("taskr-skin", next ? "arpu" : "classic");
        if (next) document.documentElement.dataset.skin = "arpu"; else delete document.documentElement.dataset.skin;
      }}
      aria-label="Switch look" title="Try the ARPU+ look"
    >
      <Palette size={20} />{!collapsed && <span>{on ? "Classic look" : "ARPU+ look"}</span>}
    </button>
  );
}

export function AppShell({ children, isAdmin = false, unread = 0, boards = [], currentBoardId = "" }: { children: React.ReactNode; isAdmin?: boolean; unread?: number; boards?: BoardOpt[]; currentBoardId?: string }) {
  const path = usePathname();
  const [collapsed, toggle] = useCollapsed();

  return (
    <div className="flex min-h-dvh">
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink bg-[var(--side)] p-2 md:flex ${collapsed ? "w-[60px]" : "w-60"}`}
      >
        <div className="flex items-center justify-between">
          {!collapsed && <span className="px-2 text-lg font-bold">Taskr</span>}
          <button
            onClick={toggle}
            className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-accent"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
        </div>
        {!collapsed && boards.length > 0 && <BoardSwitcher boards={boards} currentId={currentBoardId} isAdmin={isAdmin} />}
        <nav className="flex flex-1 flex-col gap-0.5">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium ${active ? "bg-accent text-ink" : "text-muted hover:bg-accent"}`}
              >
                <Icon size={18} />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
        <Link href="/notifications" title="Notifications" aria-label="Notifications" className="flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent">
          <Bell size={20} />{!collapsed && <span>Notifications</span>}
          {unread > 0 && <span className="ml-auto bg-accent px-1.5 text-xs font-bold text-[#111]">{unread > 99 ? "99+" : unread}</span>}
        </Link>
        {isAdmin && (
          <Link href="/automations" title="Automations" aria-label="Automations" className="flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent">
            <Zap size={20} />{!collapsed && <span>Automations</span>}
          </Link>
        )}
        {isAdmin && (
          <Link href="/admin" title="Users and invites" aria-label="Users and invites" className="flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent">
            <Users size={20} />{!collapsed && <span>Users</span>}
          </Link>
        )}
        <Link href="/profile" title="My profile" aria-label="My profile" className="flex min-h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent">
          <UserCog size={20} />{!collapsed && <span>My profile</span>}
        </Link>
        <ThemeToggle collapsed={collapsed} />
        <SkinToggle collapsed={collapsed} />
        <SignOut collapsed={collapsed} />
      </aside>

      <main className="min-w-0 flex-1 p-4 pb-24 md:px-8 md:py-6 md:pb-10">
        {boards.length > 0 && <div className="mb-3 md:hidden"><BoardSwitcher boards={boards} currentId={currentBoardId} isAdmin={isAdmin} /></div>}<div className="mx-auto w-full max-w-[1920px]"><Motion>{children}</Motion></div></main>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t border-ink bg-[var(--side)] pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Primary"
      >
        {[...mobileNav, { href: "/menu", label: "Menu", icon: Menu }].map(({ href, label, icon: Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${active ? "bg-accent text-ink" : "text-muted"}`}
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
