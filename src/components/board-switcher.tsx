"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { switchBoard } from "@/app/(app)/boards/actions";
import { NewBoardDialog } from "./new-board-dialog";

export type BoardOpt = { id: string; name: string; year: number; readOnly: boolean };

export function BoardSwitcher({ boards, currentId, isAdmin = false }: { boards: BoardOpt[]; currentId: string; isAdmin?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dlg, setDlg] = useState(false);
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
      {isAdmin && <button type="button" onClick={() => setDlg(true)} className="rounded-md px-1 py-1 text-left text-sm font-medium text-ink hover:bg-accent">+ New board</button>}
      {dlg && <NewBoardDialog boards={boards} currentId={currentId} onClose={() => setDlg(false)} />}
    </label>
  );
}
