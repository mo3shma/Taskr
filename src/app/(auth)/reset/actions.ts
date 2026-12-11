"use server";

import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { account, passwordResets, session } from "@/db/schema";

const hashOf = (t: string) => createHash("sha256").update(t).digest("hex");

export async function resetLinkValid(token: string): Promise<boolean> {
  const [r] = await db.select().from(passwordResets).where(and(eq(passwordResets.tokenHash, hashOf(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())));
  return !!r;
}

export async function redeemResetLink(token: string, password: string): Promise<{ ok: boolean; error?: string }> {
  if (password.length < 10) return { ok: false, error: "Use at least 10 characters." };
  const h = hashOf(token);
  // claim the link first so it can only ever be used once
  const claimed = await db.update(passwordResets).set({ usedAt: new Date() })
    .where(and(eq(passwordResets.tokenHash, h), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
    .returning({ userId: passwordResets.userId });
  if (!claimed.length) return { ok: false, error: "This link has expired or was already used. Ask your admin for a new one." };
  const userId = claimed[0].userId;
  const hash = await hashPassword(password);
  const upd = await db.update(account).set({ password: hash, updatedAt: new Date() }).where(and(eq(account.userId, userId), eq(account.providerId, "credential"))).returning({ id: account.id });
  if (!upd.length) {
    await db.insert(account).values({ id: crypto.randomUUID(), accountId: userId, providerId: "credential", userId, password: hash });
  }
  await db.delete(session).where(eq(session.userId, userId));
  return { ok: true };
}
