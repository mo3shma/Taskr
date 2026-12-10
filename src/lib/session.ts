import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s.user;
}

export async function requireAdmin() {
  const u = await requireUser();
  if ((u as { role?: string }).role !== "admin") redirect("/board");
  return u;
}
