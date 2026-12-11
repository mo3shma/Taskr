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
