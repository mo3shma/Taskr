"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { BOARD_COOKIE } from "@/lib/boards";

export async function switchBoard(id: string) {
  await requireUser();
  const boardId = z.uuid().parse(id);
  (await cookies()).set(BOARD_COOKIE, boardId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/", "layout");
}
