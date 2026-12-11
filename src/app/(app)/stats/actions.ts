"use server";

import { z } from "zod";
import { currentBoardId } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { loadDrill, loadStats } from "@/lib/stats-data";

const filter = z.object({ days: z.number().int().min(7).max(1100), sections: z.array(z.string().max(60)).max(60) });
const drill = filter.extend({
  kind: z.enum(["section", "label", "region", "person", "aging", "period", "status"]),
  key: z.string().max(120),
  series: z.enum(["created", "completed"]).optional(),
});

export async function getStats(input: unknown) {
  await requireUser();
  return loadStats(await currentBoardId(), filter.parse(input));
}

export async function getDrill(input: unknown) {
  await requireUser();
  return loadDrill(await currentBoardId(), drill.parse(input));
}
