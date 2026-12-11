"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { invites } from "@/db/schema";
import { requireAdmin } from "@/lib/session";

const schema = z.object({
  email: z.email(),
  role: z.enum(["admin", "member", "viewer"]),
});

export async function createInvite(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = schema.safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) return;
  await db.insert(invites).values({
    token: randomBytes(24).toString("hex"),
    email: parsed.data.email.toLowerCase(),
    role: parsed.data.role,
    invitedBy: admin.id,
    expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
  });
  revalidatePath("/admin");
}

export async function runNotionImport(): Promise<{ ok: boolean; text: string }> {
  const admin = await requireAdmin();
  try {
    const { importFromNotion } = await import("@/lib/notion-import");
    const r = await importFromNotion(admin.id);
    revalidatePath("/", "layout");
    return {
      ok: true,
      text: `Imported ${r.tasks} tasks (${r.subtasks} sub-tasks), skipped ${r.skippedExisting} already imported. ${r.projects} projects (${r.linkedToProjects} existing tasks newly linked), ${r.options} options, ${r.people} people (${r.placeholders} new placeholder members, no emails sent).`,
    };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "Import failed" };
  }
}

export async function removeNotionImport(): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  const { removeImported } = await import("@/lib/notion-import");
  const n = await removeImported();
  revalidatePath("/", "layout");
  return { ok: true, text: `Removed ${n} imported tasks.` };
}
