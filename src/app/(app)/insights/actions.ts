"use server";

import { z } from "zod";
import { requireUser } from "@/lib/session";
import { requireEditor } from "@/lib/permissions";
import { aiEnabled, aiJson, aiText } from "@/lib/ai";
import { workspaceSnapshot } from "@/lib/ai-context";
import { SECTIONS } from "@/lib/tasks";

const SYS = `You are the analyst inside a team task tracker. Use ONLY the JSON data you are given; never invent tasks, people or numbers. Be concise and concrete, name people and tasks, use short markdown with bullet points. If data is thin, say so.`;

export type AiResult = { ok: boolean; text: string };

async function guard<T>(fn: () => Promise<T>): Promise<T | { ok: false; text: string }> {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "AI request failed" };
  }
}

export type Callout = { tone: "risk" | "win" | "focus" | "info"; title: string; text: string };
export type AiRead = { ok: boolean; error?: string; headline?: string; callouts?: Callout[] };

/** One structured read for the dashboard: a headline plus short callouts (no walls of text). */
export async function aiRead(): Promise<AiRead> {
  await requireUser();
  if (!aiEnabled()) return { ok: false, error: "AI is not configured." };
  try {
    const r = await aiJson<{ headline?: string; callouts?: Callout[] }>(
      SYS + ` Reply ONLY with JSON {"headline": string (max 14 words), "callouts": [{"tone": "risk"|"win"|"focus"|"info", "title": string (max 6 words), "text": string (max 22 words, name people/tasks and numbers)}]}. Give 5 to 7 callouts: risks first, then wins, then 2 focus points for next week.`,
      JSON.stringify(await workspaceSnapshot()),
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

export async function askQuestion(question: string): Promise<AiResult> {
  await requireUser();
  const qn = z.string().trim().min(3).max(500).safeParse(question);
  if (!qn.success) return { ok: false, text: "Please type a question (3 to 500 characters)." };
  if (!aiEnabled()) return { ok: false, text: "AI is not configured." };
  return guard(async () => ({
    ok: true,
    text: await aiText(SYS + " Answer in at most 4 short bullet points.", `QUESTION: ${qn.data}\n\nDATA:\n${JSON.stringify(await workspaceSnapshot())}`),
  }));
}

export type TaskSuggestion = { section?: string; priority?: string; labels?: string[]; regions?: string[]; weight?: string; tags?: string[] };

export async function suggestTaskFields(title: string, description: string, optionNames: Record<string, string[]>): Promise<{ ok: boolean; text?: string; s?: TaskSuggestion }> {
  await requireEditor();
  if (!aiEnabled()) return { ok: false, text: "AI is not configured." };
  const t = z.string().trim().min(3).max(300).safeParse(title);
  if (!t.success) return { ok: false, text: "Write a title first." };
  try {
    const s = await aiJson<TaskSuggestion>(
      `You classify tasks for a team tracker. Reply ONLY with JSON {"section":string|null,"priority":"low"|"medium"|"high","labels":string[],"regions":string[],"weight":string|null,"tags":string[]}. Choose only from the allowed values; use empty/null when unsure.`,
      JSON.stringify({
        title: t.data, description: description.slice(0, 2000),
        allowed: { section: SECTIONS.map((x) => x.value), labels: optionNames.label ?? [], regions: optionNames.region ?? [], weight: optionNames.weight ?? [], tags: optionNames.tag ?? [] },
      }),
    );
    return { ok: true, s };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "AI request failed" };
  }
}
