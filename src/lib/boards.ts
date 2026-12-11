import "server-only";
import { cookies } from "next/headers";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { boards } from "@/db/schema";

export const BOARD_COOKIE = "taskr-board";

export type BoardInfo = { id: string; name: string; year: number; slug: string; readOnly: boolean };

export async function listBoards(): Promise<BoardInfo[]> {
  return db
    .select({ id: boards.id, name: boards.name, year: boards.year, slug: boards.slug, readOnly: boards.readOnly })
    .from(boards)
    .orderBy(desc(boards.year), desc(boards.createdAt));
}

/** The board the person is looking at: their cookie if it still exists, otherwise the newest board. */
export async function currentBoard(): Promise<BoardInfo> {
  const all = await listBoards();
  const want = (await cookies()).get(BOARD_COOKIE)?.value;
  return all.find((b) => b.id === want) ?? all[0];
}

export async function currentBoardId(): Promise<string> {
  return (await currentBoard()).id;
}

/** Newest board, independent of any request (cron, automations). */
export async function latestBoardId(): Promise<string> {
  return (await listBoards())[0].id;
}
