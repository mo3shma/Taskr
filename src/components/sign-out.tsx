"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOut({ collapsed }: { collapsed?: boolean }) {
  const router = useRouter();
  return (
    <button
      className="brut-flat flex min-h-9 w-full items-center gap-3 px-3 text-sm font-semibold"
      aria-label="Sign out"
      title="Sign out"
      onClick={async () => {
        await authClient.signOut();
        router.push("/login");
        router.refresh();
      }}
    >
      <LogOut size={20} />
      {!collapsed && <span>Sign out</span>}
    </button>
  );
}
