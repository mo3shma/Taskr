"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  KanbanSquare, List, FolderKanban, Menu, UserRound, PanelLeftClose, PanelLeftOpen, Sun, Moon,
} from "lucide-react";

const nav = [
  { href: "/me", label: "My tasks", icon: UserRound },
  { href: "/board", label: "Board", icon: KanbanSquare },
  { href: "/list", label: "List", icon: List },
  { href: "/projects", label: "Projects", icon: FolderKanban },
];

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

function ThemeToggle({ collapsed }: { collapsed?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button
      className="brut-card flex min-h-12 w-full items-center gap-3 px-3 font-bold"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
      {!collapsed && <span>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [collapsed, toggle] = useCollapsed();

  return (
    <div className="flex min-h-dvh">
      <aside
        className={`hidden shrink-0 flex-col gap-4 border-r-2 border-ink bg-card p-3 md:flex ${collapsed ? "w-[72px]" : "w-60"}`}
      >
        <div className="flex items-center justify-between">
          {!collapsed && <span className="px-1 text-2xl font-bold">Taskr</span>}
          <button
            onClick={toggle}
            className="flex size-12 items-center justify-center border-2 border-ink"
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
                className={`flex min-h-12 items-center gap-3 border-2 px-3 font-bold ${active ? "border-ink bg-accent text-[#111] shadow-[3px_3px_0_0_var(--ink)]" : "border-transparent hover:border-ink"}`}
              >
                <Icon size={20} />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
        <ThemeToggle collapsed={collapsed} />
      </aside>

      <main className="min-w-0 flex-1 p-4 pb-24 md:p-8 md:pb-8">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t-2 border-ink bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Primary"
      >
        {[...nav, { href: "/menu", label: "Menu", icon: Menu }].map(({ href, label, icon: Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${active ? "bg-accent text-[#111]" : ""}`}
            >
              <Icon size={22} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
