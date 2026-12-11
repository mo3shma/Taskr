"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Action, Cmp, Conditions, Rule, Trigger } from "@/lib/automations/types";
import { ACTION_LABELS, FIELD_LABELS, TRIGGER_LABELS } from "@/lib/automations/types";

type Opt = { value: string; label: string };
type Props = {
  save: (fd: FormData) => Promise<void>;
  initial?: { id?: string; name: string; description: string | null; trigger: Trigger; conditions: Conditions; actions: Action[] };
  users: Opt[]; sections: Opt[]; optionNames: Record<string, string[]>;
};

const input = "min-h-10 w-full border-2 border-ink bg-card px-2 text-sm";
const FIELDS = ["title", "section", "status", "priority", "dueEnd", "dueStart", "assignee", "collaborator", "label", "region", "weight", "tag", "description", "overdue", "daysToDue", "subtaskCount", "isSubtask"];
const SET_FIELDS = ["section", "status", "priority", "title", "dueEnd", "dueStart"];
const CMPS: [Cmp, string][] = [["eq", "is"], ["neq", "is not"], ["contains", "contains"], ["empty", "is empty"], ["not_empty", "is not empty"], ["lt", "is less than"], ["gt", "is more than"]];
const RECIPIENTS: Opt[] = [
  { value: "assignees", label: "Assignees" }, { value: "collaborators", label: "Collaborators" }, { value: "everyone_on_task", label: "Everyone on the task" },
  { value: "creator", label: "Creator" }, { value: "admins", label: "Admins" },
];

export function AutomationBuilder({ save, initial, users, sections, optionNames }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [trigger, setTrigger] = useState<Trigger>(initial?.trigger ?? { type: "task_created" });
  const [op, setOp] = useState<"and" | "or">(initial?.conditions.op ?? "and");
  const [rules, setRules] = useState<Rule[]>(initial?.conditions.rules ?? []);
  const [actions, setActions] = useState<Action[]>(initial?.actions ?? []);

  const upd = <T,>(arr: T[], i: number, patch: Partial<T>, set: (a: T[]) => void) => set(arr.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const sel = (value: string, onChange: (v: string) => void, opts: Opt[], placeholder?: string) => (
    <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  const valueOpts = (field: string): Opt[] | null => {
    if (field === "section") return sections;
    if (field === "status") return [{ value: "not_started", label: "Not started" }, { value: "in_progress", label: "In progress" }, { value: "done", label: "Done" }];
    if (field === "priority") return [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }];
    if (field === "assignee" || field === "collaborator") return users;
    if (optionNames[field]) return optionNames[field].map((n) => ({ value: n, label: n }));
    return null;
  };
  const valueInput = (field: string, v: string, set: (v: string) => void) => {
    const o = valueOpts(field);
    return o ? sel(v, set, o, "Pick…") : <input className={input} value={v} onChange={(e) => set(e.target.value)} placeholder={field.includes("due") || field.includes("Due") ? "YYYY-MM-DD or “today”" : "value"} />;
  };

  const defaults: Record<string, Action> = {
    set_field: { type: "set_field", field: "section", value: "" }, clear_field: { type: "clear_field", field: "dueEnd" },
    move_section: { type: "move_section", value: "uat" }, assign: { type: "assign", mode: "add", role: "assignee", userId: "creator" },
    option: { type: "option", mode: "add", kind: "label", name: "" }, set_due: { type: "set_due", days: 0, from: "today" },
    comment: { type: "comment", body: "" }, notify: { type: "notify", to: "assignees", message: "{{title}}" },
    email: { type: "email", to: "assignees", subject: "{{title}}", body: "{{title}} {{link}}" }, webhook: { type: "webhook", url: "https://" },
    create_subtask: { type: "create_subtask", title: "" }, create_task: { type: "create_task", title: "" },
    ai_autofill: { type: "ai_autofill" }, ai_summary: { type: "ai_summary" }, ai_digest: { type: "ai_digest" },
  };
  const setAct = (i: number, p: Partial<Action>) => upd(actions, i, p as Partial<Action>, setActions);
  const userOpts: Opt[] = [{ value: "creator", label: "The task creator" }, ...users];

  return (
    <form action={save} className="grid max-w-3xl gap-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="trigger" value={JSON.stringify(trigger)} />
      <input type="hidden" name="conditions" value={JSON.stringify({ op, rules, all: initial?.conditions.all })} />
      <input type="hidden" name="actions" value={JSON.stringify(actions)} />

      <div className="brut-card grid gap-2 p-4">
        <input name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Automation name" className={input} />
        <input name="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className={input} />
      </div>

      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">When</h2>
        {sel(trigger.type, (v) => setTrigger(v === "field_changed" ? { type: "field_changed", field: "section" } : v === "due_soon" ? { type: "due_soon", days: 2 } : v === "schedule" ? { type: "schedule", every: "weekly", weekday: 1, mode: "once" } : ({ type: v } as Trigger)),
          Object.entries(TRIGGER_LABELS).map(([value, label]) => ({ value, label })))}
        {trigger.type === "field_changed" && (
          <div className="grid gap-2 sm:grid-cols-2">
            {sel(trigger.field, (v) => setTrigger({ type: "field_changed", field: v as never }), ["title", "section", "status", "priority", "dueEnd", "dueStart", "assignee", "collaborator", "label", "region", "weight", "tag", "taskType", "project"].map((f) => ({ value: f, label: FIELD_LABELS[f] ?? f })))}
            {valueInput(trigger.field, trigger.to ?? "", (v) => setTrigger({ ...trigger, to: v || undefined }))}
          </div>
        )}
        {trigger.type === "due_soon" && (
          <label className="flex items-center gap-2 text-sm">Within <input type="number" min={0} max={60} className={`${input} !w-20`} value={trigger.days} onChange={(e) => setTrigger({ type: "due_soon", days: Number(e.target.value) })} /> days</label>
        )}
        {trigger.type === "schedule" && (
          <div className="grid gap-2 sm:grid-cols-3">
            {sel(trigger.every, (v) => setTrigger({ ...trigger, every: v as never }), [{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }])}
            {trigger.every === "weekly" && sel(String(trigger.weekday ?? 1), (v) => setTrigger({ ...trigger, weekday: Number(v) }), ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => ({ value: String(i), label: d })))}
            {trigger.every === "monthly" && <input type="number" min={1} max={28} className={input} value={trigger.day ?? 1} onChange={(e) => setTrigger({ ...trigger, day: Number(e.target.value) })} />}
            {sel(trigger.mode, (v) => setTrigger({ ...trigger, mode: v as never }), [{ value: "once", label: "Run once" }, { value: "per_task", label: "For each open task" }])}
          </div>
        )}
        {(trigger.type === "overdue" || trigger.type === "due_soon") && <p className="text-xs text-muted">Checked once a day (Vercel free plan). Each task triggers it once.</p>}
      </section>

      <section className="brut-card grid gap-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Only if</h2>
          {rules.length > 1 && sel(op, (v) => setOp(v as "and" | "or"), [{ value: "and", label: "ALL match" }, { value: "or", label: "ANY matches" }])}
        </div>
        {rules.length === 0 && <p className="text-xs text-muted">No conditions: it runs every time.</p>}
        {rules.map((r, i) => (
          <div key={i} className="grid gap-2 border border-ink/40 p-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
            {sel(r.field, (v) => upd(rules, i, { field: v, value: "" }, setRules), FIELDS.map((f) => ({ value: f, label: FIELD_LABELS[f] ?? f })))}
            {sel(r.cmp, (v) => upd(rules, i, { cmp: v as Cmp }, setRules), CMPS.map(([value, label]) => ({ value, label })))}
            {r.cmp === "empty" || r.cmp === "not_empty" ? <span /> : valueInput(r.field, r.value ?? "", (v) => upd(rules, i, { value: v }, setRules))}
            <button type="button" className="brut-flat flex size-10 items-center justify-center" aria-label="Remove condition" onClick={() => setRules(rules.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="brut-flat flex min-h-9 w-fit items-center gap-2 px-3 text-sm font-semibold" onClick={() => setRules([...rules, { field: "section", cmp: "eq", value: "" }])}><Plus size={16} /> Add condition</button>
      </section>

      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">Then</h2>
        {actions.map((a, i) => (
          <div key={i} className="grid gap-2 border border-ink/40 p-2">
            <div className="flex gap-2">
              {sel(a.type, (v) => setActions(actions.map((x, j) => (j === i ? defaults[v] : x))), Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })))}
              <button type="button" className="brut-flat flex size-10 shrink-0 items-center justify-center" aria-label="Remove action" onClick={() => setActions(actions.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
            {a.type === "set_field" && (
              <div className="grid gap-2 sm:grid-cols-2">
                {sel(a.field, (v) => setAct(i, { field: v, value: "" }), SET_FIELDS.map((f) => ({ value: f, label: FIELD_LABELS[f] ?? f })))}
                {valueInput(a.field, a.value, (v) => setAct(i, { value: v }))}
              </div>
            )}
            {a.type === "clear_field" && sel(a.field, (v) => setAct(i, { field: v }), ["section", "dueEnd", "dueStart", "project"].map((f) => ({ value: f, label: FIELD_LABELS[f] ?? f })))}
            {a.type === "move_section" && sel(a.value, (v) => setAct(i, { value: v }), [{ value: "none", label: "No section" }, ...sections])}
            {a.type === "assign" && (
              <div className="grid gap-2 sm:grid-cols-3">
                {sel(a.mode, (v) => setAct(i, { mode: v as never }), [{ value: "add", label: "Add" }, { value: "set", label: "Replace all with" }, { value: "remove", label: "Remove" }])}
                {sel(a.role, (v) => setAct(i, { role: v as never }), [{ value: "assignee", label: "as assignee" }, { value: "collaborator", label: "as collaborator" }])}
                {sel(a.userId.startsWith("name:") ? users.find((u) => u.label.toLowerCase() === a.userId.slice(5).toLowerCase())?.value ?? "" : a.userId, (v) => setAct(i, { userId: v }), userOpts, a.userId.startsWith("name:") ? `${a.userId.slice(5)} (by name)` : "Pick person…")}
              </div>
            )}
            {a.type === "option" && (
              <div className="grid gap-2 sm:grid-cols-3">
                {sel(a.mode, (v) => setAct(i, { mode: v as never }), [{ value: "add", label: "Add" }, { value: "remove", label: "Remove" }])}
                {sel(a.kind, (v) => setAct(i, { kind: v, name: "" }), ["label", "region", "weight", "tag"].map((k) => ({ value: k, label: FIELD_LABELS[k] })))}
                {sel(a.name, (v) => setAct(i, { name: v }), (optionNames[a.kind] ?? []).map((n) => ({ value: n, label: n })), "Pick…")}
              </div>
            )}
            {a.type === "set_due" && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                Set due date to <input type="number" className={`${input} !w-20`} value={a.days} onChange={(e) => setAct(i, { days: Number(e.target.value) })} /> days after
                {sel(a.from, (v) => setAct(i, { from: v as never }), [{ value: "today", label: "today" }, { value: "due", label: "current due date" }])}
              </div>
            )}
            {a.type === "comment" && <textarea className={`${input} min-h-16`} value={a.body} onChange={(e) => setAct(i, { body: e.target.value })} placeholder="Comment text. You can use {{title}} {{due}} {{section}} {{link}}" />}
            {a.type === "notify" && (<>{sel(a.to, (v) => setAct(i, { to: v }), RECIPIENTS)}<input className={input} value={a.message} onChange={(e) => setAct(i, { message: e.target.value })} placeholder="Message ({{title}}, {{link}}…)" /></>)}
            {a.type === "email" && (<>{sel(a.to, (v) => setAct(i, { to: v }), RECIPIENTS)}<input className={input} value={a.subject} onChange={(e) => setAct(i, { subject: e.target.value })} placeholder="Subject" /><textarea className={`${input} min-h-16`} value={a.body} onChange={(e) => setAct(i, { body: e.target.value })} /><p className="text-xs text-muted">Only sends after an admin turns email on and the provider keys are set.</p></>)}
            {a.type === "webhook" && (<><input className={input} value={a.url} onChange={(e) => setAct(i, { url: e.target.value })} placeholder="https://hook.make.com/…" /><p className="text-xs text-muted">Sends the task as JSON. https only.</p></>)}
            {a.type === "create_subtask" && <input className={input} value={a.title} onChange={(e) => setAct(i, { title: e.target.value })} placeholder="Sub-task title" />}
            {a.type === "create_task" && (
              <div className="grid gap-2 sm:grid-cols-3">
                <input className={input} value={a.title} onChange={(e) => setAct(i, { title: e.target.value })} placeholder="Title" />
                {sel(a.section ?? "", (v) => setAct(i, { section: v || undefined }), sections, "No section")}
                {sel(a.assignee ?? "", (v) => setAct(i, { assignee: v || undefined }), [{ value: "same", label: "Same assignees" }, ...users], "Nobody")}
              </div>
            )}
          </div>
        ))}
        <button type="button" className="brut-flat flex min-h-9 w-fit items-center gap-2 px-3 text-sm font-semibold" onClick={() => setActions([...actions, defaults.notify])}><Plus size={16} /> Add action</button>
      </section>

      <div className="flex gap-2">
        <button className="brut-btn">Save automation</button>
        <Link href="/automations" className="brut-flat flex min-h-10 items-center px-4 font-semibold">Cancel</Link>
      </div>
    </form>
  );
}
