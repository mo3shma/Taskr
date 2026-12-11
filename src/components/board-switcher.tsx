"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { switchBoard } from "@/app/(app)/boards/actions";

export type BoardOpt = { id: string; name: string; year: number; readOnly: boolean };

export function BoardSwitcher({ boards, currentId }: { boards: BoardOpt[]; currentId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const cur = boards.find((b) => b.id === currentId);
  return (
    <label className="grid gap-1 px-1 text-xs font-medium text-muted">
      Board
      <select
        value={currentId}
        disabled={pending}
        aria-label="Board"
        onChange={(e) => start(async () => { await switchBoard(e.target.value); router.refresh(); })}
        className="min-h-9 rounded-md border border-ink bg-card px-2 text-sm font-semibold text-ink"
      >
        {boards.map((b) => <option key={b.id} value={b.id}>{b.name}{b.readOnly ? " (read only)" : ""}</option>)}
      </select>
      {cur?.readOnly && <span>Read only</span>}
    </label>
  );
}
