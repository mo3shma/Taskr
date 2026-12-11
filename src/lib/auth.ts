import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

const socialProviders = {
  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
    : {}),
  ...(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET
    ? {
        microsoft: {
          clientId: process.env.MICROSOFT_CLIENT_ID,
          clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
          tenantId: "common",
        },
      }
    : {}),
};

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
  socialProviders,
  account: { accountLinking: { enabled: true, trustedProviders: ["google", "microsoft"] } },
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
          const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.user);
          if (count === 0) return { data: { ...u, role: "admin" } };
          const [invite] = await db.select().from(schema.invites).where(openInvite(u.email)).limit(1);
          if (!invite) throw new APIError("FORBIDDEN", { message: "This email has not been invited." });
          return { data: { ...u, role: invite.role } };
        },
        after: async (u) => {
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

export const enabledProviders = Object.keys(socialProviders) as ("google" | "microsoft")[];
