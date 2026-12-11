import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { automations } from "@/db/schema";
import type { Action, Conditions, Trigger } from "./types";

type Tpl = { key: string; name: string; description: string; enabled: boolean; trigger: Trigger; conditions?: Conditions; actions: Action[] };
const none: Conditions = { op: "and", rules: [] };

/** The only automation Mo wants: completed in a backlog/progress section moves to UAT. */
export const TEMPLATES: Tpl[] = [
  {
    key: "notion_completed_to_uat", enabled: true,
    name: "Completed in backlog or progress: move to UAT",
    description: "Recreates the Notion automation. When a task is marked completed while in Sprint Backlog, Product Backlog or In Progress, move it to UAT together with its sub-tasks. Sub-tasks on their own never trigger it.",
    trigger: { type: "field_changed", field: "status", to: "done" },
    conditions: { op: "or", all: [{ field: "isSubtask", cmp: "eq", value: "false" }], rules: [
      { field: "section", cmp: "eq", value: "sprint_backlog" },
      { field: "section", cmp: "eq", value: "product_backlog" },
      { field: "section", cmp: "eq", value: "in_progress" },
    ] },
    actions: [{ type: "set_field", field: "section", value: "uat" }],
  },
];

/** Idempotent: inserts missing templates by key; never touches ones that already exist (so edits and toggles stick). */
export async function installTemplates(createdBy?: string, boardId?: string) {
  const have = new Set((await db.select({ k: automations.templateKey }).from(automations).where(boardId ? eq(automations.boardId, boardId) : undefined)).map((r) => r.k));
  let added = 0;
  for (const t of TEMPLATES) {
    if (have.has(t.key)) continue;
    await db.insert(automations).values({
      name: t.name, description: t.description, enabled: t.enabled, trigger: t.trigger, conditions: t.conditions ?? none,
      actions: t.actions, templateKey: t.key, createdBy: createdBy ?? null, ...(boardId ? { boardId } : {}),
    }).onConflictDoNothing();
    added++;
  }
  return added;
}
