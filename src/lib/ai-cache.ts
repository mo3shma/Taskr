import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { aiEnabled, aiJson } from "@/lib/ai";
import { workspaceSnapshot } from "@/lib/ai-context";
import type { AiRead, Callout } from "@/app/(app)/insights/actions";

const SYS = `You are the analyst inside a team task tracker. Use ONLY the JSON data you are given; never invent tasks, people or numbers. Be concise and concrete, name people and tasks, use short markdown with bullet points. If data is thin, say so.`;

const keyFor = (boardId: string) => `ai_read:${boardId}`;
export type CachedRead = { at: string; read: AiRead };

export async function saveAiRead(boardId: string, read: AiRead) {
  const value = JSON.stringify({ at: new Date().toISOString(), read } satisfies CachedRead);
  const key = keyFor(boardId);
  await db.insert(appSettings).values({ key, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
}

export async function loadAiRead(boardId: string): Promise<CachedRead | null> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, keyFor(boardId)));
  if (!r) return null;
  try { return JSON.parse(r.value) as CachedRead; } catch { return null; }
}

/** Build one structured read (no auth check: only called from server code). */
export async function buildAiRead(boardId: string): Promise<AiRead> {
  if (!aiEnabled()) return { ok: false, error: "AI is not configured." };
  try {
    const r = await aiJson<{ headline?: string; callouts?: Callout[] }>(
      SYS + ` Reply ONLY with JSON {"headline": string (max 14 words), "callouts": [{"tone": "risk"|"win"|"focus"|"info", "title": string (max 6 words), "text": string (max 22 words, name people/tasks and numbers)}]}. Give 5 to 7 callouts: risks first, then wins, then 2 focus points for next week.`,
      JSON.stringify(await workspaceSnapshot(boardId)),
    );
    const callouts = (r.callouts ?? []).filter((c) => c && c.title && c.text).slice(0, 8).map((c) => ({
      tone: (["risk", "win", "focus", "info"].includes(c.tone) ? c.tone : "info") as Callout["tone"],
      title: String(c.title).slice(0, 60), text: String(c.text).slice(0, 220),
    }));
    return { ok: true, headline: String(r.headline ?? "").slice(0, 120), callouts };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "AI request failed" };
  }
}

