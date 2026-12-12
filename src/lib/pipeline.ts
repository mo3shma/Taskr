/** Pipeline stages are derived from where a task sits (section) and its status, so the pipeline never needs its own bookkeeping. */
export type Stage = "backlog" | "build" | "uat" | "done" | "hold";
export const STAGES: { key: Stage; label: string; color: string; hint: string }[] = [
  { key: "backlog", label: "Backlog", color: "#8DA2C8", hint: "Waiting to start" },
  { key: "build", label: "In progress", color: "#F5A524", hint: "Being built now" },
  { key: "uat", label: "UAT", color: "#8E6BD8", hint: "Being tested" },
  { key: "done", label: "Done", color: "#2CBC85", hint: "Finished" },
];

export function stageOf(section: string | null, status: "not_started" | "in_progress" | "done"): Stage {
  const s = section ?? "";
  if (status === "done" || /^(done|closed)/.test(s)) return "done";
  if (/^uat/.test(s)) return "uat";
  if (/^hold/.test(s)) return "hold";
  if (status === "in_progress" || /^in_progress/.test(s)) return "build";
  return "backlog";
}

export type PipeTask = {
  id: string; title: string; stage: Stage; section: string | null; priority: "low" | "medium" | "high"; due: string | null; overdue: boolean;
  assignee: string | null; assigneeId: string | null; project: string | null; subTotal: number; subDone: number; doneAt: string | null; createdAt: string;
};
