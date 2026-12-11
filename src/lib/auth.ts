import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { getAllowedDomains } from "@/lib/domains";

/** Move tasks of an imported placeholder member (same email) to the freshly created real account. */
export async function claimPlaceholder(newId: string, email: string) {
  const claims = await db.select().from(schema.placeholderClaims).where(sql`lower(${schema.placeholderClaims.realEmail}) = ${email.toLowerCase()}`);
  for (const c of claims) {
    await db.execute(sql`delete from task_assignees ph using task_assignees r where ph.user_id = ${c.userId} and r.user_id = ${newId} and r.task_id = ph.task_id`);
    await db.execute(sql`update task_assignees set user_id = ${newId} where user_id = ${c.userId}`);
    await db.execute(sql`update tasks set created_by = ${newId} where created_by = ${c.userId}`);
    await db.execute(sql`delete from "user" where id = ${c.userId}`);
  }
}

function openInvite(email: string) {
  return and(
    eq(sql`lower(${schema.invites.email})`, email.toLowerCase()),
    isNull(schema.invites.usedAt),
    gt(schema.invites.expiresAt, new Date()),
  );
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  // A team of ~10 shares one office IP and may sign in at the same minute. Limits are per IP:
  // sign-in 40/min still stops password guessing (passwords are 10+ chars), everything else is loose.
  rateLimit: {
    enabled: true,
    window: 60,
    max: 300,
    customRules: {
      "/sign-in/email": { window: 60, max: 40 },
      "/sign-up/email": { window: 60, max: 20 },
      "/forget-password": { window: 300, max: 10 },
    },
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "member", input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Invite-only: the very first account becomes admin, everyone else needs an open invite for their email.
        before: async (u) => {
          const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.user).where(sql`${schema.user.id} not like 'ph\\_%'`);
          if (count === 0) return { data: { ...u, role: "admin" } };
          const domains = await getAllowedDomains();
          if (domains.length && !domains.includes(u.email.toLowerCase().split("@")[1] ?? "")) {
            throw new APIError("FORBIDDEN", { message: `Please use your work email (${domains.map((d) => "@" + d).join(", ")}).` });
          }
          const [invite] = await db.select().from(schema.invites).where(openInvite(u.email)).limit(1);
          if (!invite) throw new APIError("FORBIDDEN", { message: "This email has not been invited." });
          return { data: { ...u, role: invite.role } };
        },
        after: async (u) => {
          await claimPlaceholder(u.id, u.email);
          await db
            .update(schema.invites)
            .set({ usedAt: new Date() })
            .where(openInvite(u.email));
        },
      },
    },
  },
  plugins: [nextCookies()],
});

