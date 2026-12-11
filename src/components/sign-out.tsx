"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOut({ collapsed }: { collapsed?: boolean }) {
  const router = useRouter();
  return (
    <button
      className="flex min-h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent"
      aria-label="Sign out"
      title="Sign out"
      onClick={async () => {
        await authClient.signOut();
        router.push("/login");
        router.refresh();
      }}
    >
      <LogOut size={18} />
      {!collapsed && <span>Sign out</span>}
    </button>
  );
}
