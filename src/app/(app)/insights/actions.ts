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

export async function weeklySummary(): Promise<AiResult> {
  await requireUser();
  if (!aiEnabled()) return { ok: false, text: "AI is not configured." };
  return guard(async () => ({
    ok: true,
    text: await aiText(SYS, `Write a weekly summary for the team lead: what moved (created vs completed last 7 days), who is loaded, what is stuck, and 3 suggested focus points for next week.\n\nDATA:\n${JSON.stringify(await workspaceSnapshot())}`),
  }));
}

export async function riskFlags(): Promise<AiResult> {
  await requireUser();
  if (!aiEnabled()) return { ok: false, text: "AI is not configured." };
  return guard(async () => ({
    ok: true,
    text: await aiText(SYS, `List the top risks: overdue work, overloaded people, sections piling up, projects slipping. Rank by severity (High/Medium/Low) with one line of suggested action each.\n\nDATA:\n${JSON.stringify(await workspaceSnapshot())}`),
  }));
}

export async function askQuestion(question: string): Promise<AiResult> {
  await requireUser();
  const qn = z.string().trim().min(3).max(500).safeParse(question);
  if (!qn.success) return { ok: false, text: "Please type a question (3 to 500 characters)." };
  if (!aiEnabled()) return { ok: false, text: "AI is not configured." };
  return guard(async () => ({
    ok: true,
    text: await aiText(SYS, `Answer the question from the data. If the data cannot answer it, say what is missing.\n\nQUESTION: ${qn.data}\n\nDATA:\n${JSON.stringify(await workspaceSnapshot())}`),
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
