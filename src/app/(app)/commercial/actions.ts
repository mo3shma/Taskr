"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { parseCommercial, saveCommercial } from "@/lib/commercial";

export async function importCommercial(_prev: { ok: boolean; msg: string } | null, fd: FormData): Promise<{ ok: boolean; msg: string }> {
  await requireAdmin();
  try {
    const file = fd.get("file");
    const text = file instanceof File && file.size ? await file.text() : String(fd.get("json") ?? "");
    if (!text.trim()) return { ok: false, msg: "Choose a JSON file or paste the JSON." };
    if (text.length > 5_000_000) return { ok: false, msg: "That file is too large (5 MB max)." };
    const rows = parseCommercial(JSON.parse(text));
    const n = await saveCommercial(rows);
    revalidatePath("/commercial");
    return { ok: true, msg: `Saved ${n} days (${rows[0]?.day} to ${rows.at(-1)?.day}).` };
  } catch (e) {
    return { ok: false, msg: e instanceof Error ? e.message : "Could not import that file." };
  }
}
