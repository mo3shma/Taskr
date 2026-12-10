import { requireUser } from "./session";

export async function requireEditor() {
  const u = await requireUser();
  if ((u as { role?: string }).role === "viewer") throw new Error("Viewers cannot edit tasks");
  return u;
}
