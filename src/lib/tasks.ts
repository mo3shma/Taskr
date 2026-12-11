/** Starter sections for a new board. Real sections live in the board_sections table. */
export const DEFAULT_SECTIONS = [
  { value: "sprint_backlog", label: "Sprint Backlog", color: "#f3c9a5" },
  { value: "product_backlog", label: "Product Backlog", color: "#bcd6ea" },
  { value: "tech_issues", label: "Tech Issues", color: "#eebfd3" },
  { value: "uat", label: "UAT", color: "#d9c3a6" },
  { value: "closed_weekly_meeting", label: "Closed - Weekly Meeting Only", color: "#d9c8ef" },
  { value: "hold", label: "Hold", color: "#efe0a0" },
  { value: "in_progress", label: "In Progress", color: "#bfe3c8" },
  { value: "done", label: "Done", color: "#b5e0da" },
] as const;

export type Section = string;
export type ColumnDef = { value: string; label: string; color: string };
export const NO_SECTION = { value: "none", label: "No section", color: "#dcdad4" } as const;
export type BoardSection = string;
export const withNone = (sections: ColumnDef[]): ColumnDef[] => [NO_SECTION, ...sections];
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
  section: BoardSection;
  status: "not_started" | "in_progress" | "done";
  priority: "low" | "medium" | "high";
  dueEnd: string | null;
  createdAt: string;
  createdTs: number;
  overdueDays: number;
  position: number;
  assignee: string | null;
  people: string[];
  labelNames: string[];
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
