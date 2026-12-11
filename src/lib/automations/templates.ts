import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { automations, user } from "@/db/schema";
import type { Action, Conditions, Trigger } from "./types";

type Tpl = { key: string; name: string; description: string; enabled: boolean; trigger: Trigger; conditions?: Conditions; actions: Action[] };
const none: Conditions = { op: "and", rules: [] };

/** Mo's three Notion automations, recreated (enabled), then optional starters (disabled). */
export const TEMPLATES: Tpl[] = [
  {
    key: "notion_tech_issue_intake", enabled: true,
    name: "Tech Issues: set team and due today",
    description: "Recreates the Notion automation. When a task is created in Tech Issues, replace collaborators with the support team and set Due to today. Edit the people list if it is incomplete.",
    trigger: { type: "task_created" },
    conditions: { op: "and", rules: [{ field: "section", cmp: "eq", value: "tech_issues" }] },
    actions: [
      { type: "assign", mode: "set", role: "collaborator", userId: "name:Mohamed Ashmawy" },
      { type: "assign", mode: "add", role: "collaborator", userId: "name:Mohamed Shereen" },
      { type: "set_field", field: "dueEnd", value: "today" },
    ],
  },
  {
    key: "notion_completed_to_uat", enabled: true,
    name: "Completed in backlog or progress: move to UAT",
    description: "Recreates the Notion automation. When a task is marked completed while in Sprint Backlog, Product Backlog or In Progress, move it to UAT.",
    trigger: { type: "field_changed", field: "status", to: "done" },
    conditions: { op: "or", rules: [
      { field: "section", cmp: "eq", value: "sprint_backlog" },
      { field: "section", cmp: "eq", value: "product_backlog" },
      { field: "section", cmp: "eq", value: "in_progress" },
    ] },
    actions: [{ type: "set_field", field: "section", value: "uat" }],
  },
  {
    key: "notion_orange_assignees", enabled: true,
    name: "Tech Issues with “Orange”: assign Elsawaf and Mostafa",
    description: "Recreates the Notion automation. When a Tech Issues task has “Orange” in its name, replace the assignee with Mohamed ElSawaf and Mostafa Mohamed.",
    trigger: { type: "task_created" },
    conditions: { op: "and", rules: [{ field: "section", cmp: "eq", value: "tech_issues" }, { field: "title", cmp: "contains", value: "Orange" }] },
    actions: [
      { type: "assign", mode: "set", role: "assignee", userId: "name:Mohamed ElSawaf" },
      { type: "assign", mode: "add", role: "assignee", userId: "name:Mostafa Mohamed" },
    ],
  },
  {
    key: "notion_ooredoo_assignees", enabled: true,
    name: "Tech Issues with “Ooredoo”: assign Ahmed and Mahmoud",
    description: "Recreates the Notion automation. When a Tech Issues task has “Ooredoo” in its name (any case), replace the assignee with Ahmed Ismail and Mahmoud Sobeih.",
    trigger: { type: "task_created" },
    conditions: { op: "and", rules: [{ field: "section", cmp: "eq", value: "tech_issues" }, { field: "title", cmp: "contains", value: "ooredoo" }] },
    actions: [
      { type: "assign", mode: "set", role: "assignee", userId: "name:Ahmed Ismail" },
      { type: "assign", mode: "add", role: "assignee", userId: "name:Mahmoud Sobeih" },
    ],
  },
  {
    key: "starter_done_stamp", enabled: false, name: "Completed: tell the creator",
    description: "When a task is completed, notify whoever created it.",
    trigger: { type: "task_completed" },
    actions: [{ type: "notify", to: "creator", message: "“{{title}}” was completed. {{link}}" }],
  },
  {
    key: "starter_overdue", enabled: false, name: "Overdue: comment and notify assignees",
    description: "Daily check. Comments on late tasks and notifies the people on them (once per task).",
    trigger: { type: "overdue" },
    actions: [
      { type: "comment", body: "This task is overdue (was due {{due}})." },
      { type: "notify", to: "everyone_on_task", message: "Overdue: “{{title}}” was due {{due}}. {{link}}" },
    ],
  },
  {
    key: "starter_due_soon", enabled: false, name: "Due in 2 days: remind assignees",
    description: "Daily check. Reminds assignees two days ahead.",
    trigger: { type: "due_soon", days: 2 },
    actions: [{ type: "notify", to: "assignees", message: "Due soon: “{{title}}” is due {{due}}. {{link}}" }],
  },
  {
    key: "starter_subtasks_done", enabled: false, name: "All sub-tasks done: notify and comment",
    description: "When the last sub-task is ticked, comment on the parent and notify its assignees.",
    trigger: { type: "subtasks_done" },
    actions: [
      { type: "comment", body: "All sub-tasks are done." },
      { type: "notify", to: "assignees", message: "All sub-tasks of “{{title}}” are done. {{link}}" },
    ],
  },
  {
    key: "starter_ticket_autofill", enabled: false, name: "New Tech Issue: AI fill-in",
    description: "When a Tech Issues task is created, let AI fill the empty department, region, weight and tags.",
    trigger: { type: "task_created" },
    conditions: { op: "and", rules: [{ field: "section", cmp: "eq", value: "tech_issues" }] },
    actions: [{ type: "ai_autofill" }],
  },
  {
    key: "starter_assignee_added", enabled: false, name: "Assigned to you: notify",
    description: "When someone is added as assignee, they get a notification.",
    trigger: { type: "field_changed", field: "assignee" },
    actions: [{ type: "notify", to: "assignees", message: "You are assigned: “{{title}}”. {{link}}" }],
  },
  {
    key: "starter_urgent_weight", enabled: false, name: "Priority set to high: notify admins",
    description: "When a task becomes high priority, notify the admins.",
    trigger: { type: "field_changed", field: "priority", to: "high" },
    actions: [{ type: "notify", to: "admins", message: "High priority: “{{title}}”. {{link}}" }],
  },
  {
    key: "starter_weekly_digest", enabled: false, name: "Weekly AI digest to admins",
    description: "Every Monday, an AI summary of the workspace goes to the admins' notifications.",
    trigger: { type: "schedule", every: "weekly", weekday: 1, mode: "once" },
    actions: [{ type: "ai_digest" }],
  },
];

/** Idempotent: inserts missing templates by key; never touches ones that already exist (so edits and toggles stick). */
export async function installTemplates(createdBy?: string) {
  // Mo named a person who may not be a member yet: make an imported placeholder so assignment works and can be claimed later.
  const [shereen] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.name}) = 'mohamed shereen'`);
  if (!shereen) {
    await db.insert(user).values({ id: "ph_manual_mohamed_shereen", name: "Mohamed Shereen", email: "ph_manual_mohamed_shereen@placeholder.invalid", emailVerified: false, role: "member" }).onConflictDoNothing();
  }
  const have = new Set((await db.select({ k: automations.templateKey }).from(automations)).map((r) => r.k));
  let added = 0;
  for (const t of TEMPLATES) {
    if (have.has(t.key)) continue;
    await db.insert(automations).values({
      name: t.name, description: t.description, enabled: t.enabled, trigger: t.trigger, conditions: t.conditions ?? none,
      actions: t.actions, templateKey: t.key, createdBy: createdBy ?? null,
    }).onConflictDoNothing();
    added++;
  }
  return added;
}
