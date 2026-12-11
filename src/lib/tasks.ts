export const SECTIONS = [
  { value: "sprint_backlog", label: "Sprint Backlog", color: "#ffa95c" },
  { value: "product_backlog", label: "Product Backlog", color: "#7ab7ff" },
  { value: "tech_issues", label: "Tech Issues", color: "#ff8fb1" },
  { value: "uat", label: "UAT", color: "#c8a27a" },
  { value: "closed_weekly_meeting", label: "Closed - Weekly Meeting Only", color: "#c9a7ff" },
  { value: "hold", label: "Hold", color: "#ffe066" },
  { value: "in_progress", label: "In Progress", color: "#7be0a0" },
  { value: "done", label: "Done", color: "#5ed6c7" },
] as const;

export type Section = (typeof SECTIONS)[number]["value"];
export const NO_SECTION = { value: "none", label: "No section", color: "#d9d3c3" } as const;
export type BoardSection = Section | "none";
export const BOARD_COLUMNS = [NO_SECTION, ...SECTIONS] as const;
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
