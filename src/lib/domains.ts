import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

const KEY = "allowed_domains";
const DEFAULT = ["arpuplus.com"];

/** Work-email domains that may sign up. An empty saved list means anyone invited may join. */
export async function getAllowedDomains(): Promise<string[]> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  if (!row) return DEFAULT;
  return row.value.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
}

export async function setAllowedDomains(domains: string[]) {
  const value = domains.join(",");
  await db.insert(appSettings).values({ key: KEY, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
}

export async function isAllowedEmail(email: string): Promise<boolean> {
  const list = await getAllowedDomains();
  if (list.length === 0) return true;
  const domain = email.toLowerCase().split("@")[1] ?? "";
  return list.includes(domain);
}
