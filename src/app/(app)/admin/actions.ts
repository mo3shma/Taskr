"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { eq } from "drizzle-orm";
import { invites, passwordResets, user } from "@/db/schema";
import { isAllowedEmail, setAllowedDomains } from "@/lib/domains";
import { requireAdmin } from "@/lib/session";

const schema = z.object({
  email: z.email(),
  role: z.enum(["admin", "member", "viewer"]),
});

export async function createInvite(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = schema.safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) return;
  if (!(await isAllowedEmail(parsed.data.email))) return;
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
      text: `Imported ${r.tasks} tasks (${r.subtasks} sub-tasks), skipped ${r.skippedExisting} already imported. ${r.projects} projects, ${r.linksAdded} file links, ${r.options} options, ${r.people} people (${r.placeholders} new placeholder members, no emails sent).`,
    };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "Import failed" };
  }
}

export async function syncNotionStep(reset: boolean) {
  const admin = await requireAdmin();
  const { resetSync, syncNotionBatch } = await import("@/lib/notion-sync");
  if (reset) await resetSync();
  try {
    const r = await syncNotionBatch(admin.id, 12);
    if (r.remaining === 0) revalidatePath("/", "layout");
    return { ok: true as const, ...r };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Sync failed" };
  }
}

export async function removeNotionImport(): Promise<{ ok: boolean; text: string }> {
  await requireAdmin();
  const { removeImported } = await import("@/lib/notion-import");
  const n = await removeImported();
  revalidatePath("/", "layout");
  return { ok: true, text: `Removed ${n} imported tasks.` };
}

export async function renamePlaceholder(formData: FormData) {
  await requireAdmin();
  const id = z.string().startsWith("ph_").parse(formData.get("id"));
  const name = z.string().trim().min(1).max(100).parse(formData.get("name"));
  await db.update(user).set({ name }).where(eq(user.id, id));
  revalidatePath("/", "layout");
}

export async function mergePlaceholderInto(formData: FormData) {
  await requireAdmin();
  const from = z.string().startsWith("ph_").parse(formData.get("id"));
  const to = z.string().min(1).parse(formData.get("into"));
  const { mergePlaceholder } = await import("@/lib/merge-user");
  await mergePlaceholder(from, to);
  revalidatePath("/", "layout");
}

/** Admin: make a one-time password reset link (valid 24 hours) to hand to a team member. */
export async function createResetLink(userId: string): Promise<{ ok: boolean; path?: string; error?: string }> {
  const admin = await requireAdmin();
  const [u] = await db.select().from(user).where(eq(user.id, userId));
  if (!u || u.id.startsWith("ph_")) return { ok: false, error: "That person has no account yet." };
  const token = randomBytes(24).toString("hex");
  await db.insert(passwordResets).values({
    tokenHash: createHash("sha256").update(token).digest("hex"),
    userId: u.id,
    createdBy: admin.id,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
  });
  return { ok: true, path: `/reset/${token}` };
}

/** Admin: set which work-email domains may sign up (comma separated). */
export async function saveAllowedDomains(formData: FormData) {
  await requireAdmin();
  const list = String(formData.get("domains") ?? "").split(/[,\s]+/).map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d));
  await setAllowedDomains(list);
  revalidatePath("/admin");
}
