export const SECTIONS = [
  { value: "sprint_backlog", label: "Sprint Backlog", color: "var(--blue)" },
  { value: "product_backlog", label: "Product Backlog", color: "var(--accent)" },
  { value: "tech_issues", label: "Tech Issues", color: "var(--pink)" },
  { value: "uat", label: "UAT", color: "var(--orange)" },
  { value: "closed_weekly_meeting", label: "Closed - Weekly Meeting Only", color: "var(--muted)" },
  { value: "hold", label: "Hold", color: "var(--muted)" },
  { value: "in_progress", label: "In Progress", color: "var(--green)" },
  { value: "done", label: "Done", color: "var(--green)" },
] as const;

export type Section = (typeof SECTIONS)[number]["value"];
export const STATUSES = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;
export const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;

export type BoardTask = {
  id: string;
  title: string;
  section: Section;
  status: "not_started" | "in_progress" | "done";
  priority: "low" | "medium" | "high";
  dueEnd: string | null;
  position: number;
  assignee: string | null;
  project: string | null;
  labels: string | null;
  overdue: boolean;
};

export const TASK_TYPES = [
  { value: "default", label: "Default task" },
  { value: "approval", label: "Approval" },
  { value: "milestone", label: "Milestone" },
] as const;

export const TRIAGE = [
  { value: "", label: "None" },
  { value: "inbox", label: "Inbox" },
  { value: "upcoming", label: "Upcoming" },
] as const;

export type Option = { id: string; name: string; kind: string };
