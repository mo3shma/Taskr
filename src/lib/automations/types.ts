export const SCALAR_FIELDS = ["title", "section", "status", "priority", "taskType", "dueStart", "dueEnd", "project"] as const;
export const PEOPLE_FIELDS = ["assignee", "collaborator"] as const;
export const OPTION_FIELDS = ["label", "region", "weight", "tag"] as const;
export type FieldKey = (typeof SCALAR_FIELDS)[number] | (typeof PEOPLE_FIELDS)[number] | (typeof OPTION_FIELDS)[number];
export const FIELD_LABELS: Record<string, string> = {
  title: "Title", section: "Section", status: "Status", priority: "Priority", taskType: "Task type",
  dueStart: "Start date", dueEnd: "Due date", project: "Project", assignee: "Assignee", collaborator: "Collaborator",
  label: "Department", region: "Region", weight: "Weight", tag: "Tag",
  description: "Description", overdue: "Is overdue", daysToDue: "Days until due", subtaskCount: "Number of sub-tasks",
  isSubtask: "Is a sub-task",
};

export type Trigger =
  | { type: "task_created" }
  | { type: "field_changed"; field: FieldKey; to?: string }
  | { type: "task_completed" }
  | { type: "comment_added" }
  | { type: "subtasks_done" }
  | { type: "overdue" }
  | { type: "due_soon"; days: number }
  | { type: "schedule"; every: "daily" | "weekly" | "monthly"; weekday?: number; day?: number; mode: "per_task" | "once" };

export type Cmp = "eq" | "neq" | "contains" | "empty" | "not_empty" | "lt" | "gt";
export type Rule = { field: string; cmp: Cmp; value?: string };
export type Conditions = { op: "and" | "or"; rules: Rule[]; /** extra rules that must ALL hold, on top of rules */ all?: Rule[] };

export type Action =
  | { type: "set_field"; field: string; value: string }
  | { type: "clear_field"; field: string }
  | { type: "move_section"; value: string }
  | { type: "assign"; mode: "add" | "remove" | "set"; role: "assignee" | "collaborator"; userId: string }
  | { type: "option"; mode: "add" | "remove"; kind: string; name: string }
  | { type: "set_due"; days: number; from: "today" | "due" }
  | { type: "comment"; body: string }
  | { type: "notify"; to: string; message: string }
  | { type: "email"; to: string; subject: string; body: string }
  | { type: "webhook"; url: string }
  | { type: "create_subtask"; title: string }
  | { type: "create_task"; title: string; section?: string; assignee?: string }
  | { type: "ai_autofill" }
  | { type: "ai_summary" }
  | { type: "ai_digest" };

export const TRIGGER_LABELS: Record<Trigger["type"], string> = {
  task_created: "A task is created",
  field_changed: "A field changes",
  task_completed: "A task is completed",
  comment_added: "A comment is added",
  subtasks_done: "All sub-tasks are done",
  overdue: "A task becomes overdue (daily check)",
  due_soon: "A task is due soon (daily check)",
  schedule: "On a schedule",
};

export const ACTION_LABELS: Record<Action["type"], string> = {
  set_field: "Set a field", clear_field: "Clear a field", move_section: "Move to section", assign: "Assign people",
  option: "Add or remove department / region / weight / tag", set_due: "Set due date relative to…", comment: "Add a comment",
  notify: "Send in-app notification", email: "Send email (needs admin to enable)", webhook: "Call a webhook",
  create_subtask: "Create a sub-task", create_task: "Create a new task", ai_autofill: "AI: fill in fields",
  ai_summary: "AI: summarize into a comment", ai_digest: "AI: weekly digest to admins",
};

export function describeTrigger(t: Trigger): string {
  switch (t.type) {
    case "field_changed": return `${FIELD_LABELS[t.field] ?? t.field} changes${t.to ? ` to “${t.to}”` : ""}`;
    case "due_soon": return `A task is due within ${t.days} day(s)`;
    case "schedule": return `${t.every === "weekly" ? `Weekly (${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.weekday ?? 1]})` : t.every === "monthly" ? `Monthly (day ${t.day ?? 1})` : "Daily"}, ${t.mode === "once" ? "once" : "for each matching task"}`;
    default: return TRIGGER_LABELS[t.type];
  }
}
