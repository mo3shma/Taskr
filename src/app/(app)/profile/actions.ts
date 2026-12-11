"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { account, user } from "@/db/schema";
import { claimPlaceholder } from "@/lib/auth";
import { getAllowedDomains, isAllowedEmail } from "@/lib/domains";
import { requireUser } from "@/lib/session";

type R = { ok: boolean; error?: string };

async function checkPassword(userId: string, password: string): Promise<boolean> {
  const [acc] = await db.select().from(account).where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
  if (!acc?.password) return false;
  return verifyPassword({ hash: acc.password, password });
}

export async function updateName(name: string): Promise<R> {
  const me = await requireUser();
  const n = z.string().trim().min(1).max(80).safeParse(name);
  if (!n.success) return { ok: false, error: "Type your name." };
  await db.update(user).set({ name: n.data, updatedAt: new Date() }).where(eq(user.id, me.id));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Change your sign-in email to another work email. Keeps your password, tasks and role. */
export async function changeEmail(newEmail: string, currentPassword: string): Promise<R> {
  const me = await requireUser();
  const e = z.email().safeParse(newEmail.trim());
  if (!e.success) return { ok: false, error: "Type a valid email." };
  const email = e.data.toLowerCase();
  if (!(await isAllowedEmail(email))) {
    const d = await getAllowedDomains();
    return { ok: false, error: `Use your work email (${d.map((x) => "@" + x).join(", ")}).` };
  }
  if (!(await checkPassword(me.id, currentPassword))) return { ok: false, error: "Your current password is not right." };
  const [taken] = await db.select({ id: user.id }).from(user).where(and(sql`lower(${user.email}) = ${email}`, ne(user.id, me.id)));
  if (taken && !taken.id.startsWith("ph_")) return { ok: false, error: "That email is already used by another account." };
  if (taken) await db.update(user).set({ email: `${taken.id}@merged.invalid` }).where(eq(user.id, taken.id));
  await db.update(user).set({ email, updatedAt: new Date() }).where(eq(user.id, me.id));
  await claimPlaceholder(me.id, email);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<R> {
  const me = await requireUser();
  if (newPassword.length < 10) return { ok: false, error: "Use at least 10 characters." };
  if (!(await checkPassword(me.id, currentPassword))) return { ok: false, error: "Your current password is not right." };
  const hash = await hashPassword(newPassword);
  await db.update(account).set({ password: hash, updatedAt: new Date() }).where(and(eq(account.userId, me.id), eq(account.providerId, "credential")));
  return { ok: true };
}
