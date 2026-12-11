"use client";

import { useRouter } from "next/navigation";

/** Mobile replacement for a row of tab links: a dropdown that navigates. */
export function NavSelect({ options, value, label }: { options: { href: string; label: string }[]; value: string; label: string }) {
  const router = useRouter();
  return (
    <select
      aria-label={label} value={value} onChange={(e) => router.push(e.target.value)}
      className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm font-semibold"
    >
      {options.map((o) => <option key={o.href} value={o.href}>{o.label}</option>)}
    </select>
  );
}
