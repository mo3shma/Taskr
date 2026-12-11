import { eq } from "drizzle-orm";
import { db } from "@/db";
import { boards, tasks } from "@/db/schema";
import { currentBoard } from "./boards";
import { requireUser } from "./session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Anyone except viewers may edit, and nobody may edit a read-only board.
 * Pass a task id (or a FormData with id/taskId/parentId) to check that task's board; otherwise the board you are viewing is checked.
 */
export async function requireEditor(target?: string | FormData | null) {
  const u = await requireUser();
  if ((u as { role?: string }).role === "viewer") throw new Error("Viewers cannot edit tasks");
  let taskId: string | null = null;
  if (typeof target === "string") taskId = target;
  else if (target) for (const k of ["taskId", "parentId", "id"]) { const v = target.get(k); if (typeof v === "string" && UUID.test(v)) { taskId = v; break; } }
  let readOnly: boolean | undefined;
  if (taskId && UUID.test(taskId)) {
    const [r] = await db.select({ ro: boards.readOnly }).from(tasks).innerJoin(boards, eq(boards.id, tasks.boardId)).where(eq(tasks.id, taskId));
    readOnly = r?.ro;
  }
  if (readOnly === undefined) readOnly = (await currentBoard()).readOnly;
  if (readOnly) throw new Error("This board is read-only. An admin can unlock it.");
  return u;
}
