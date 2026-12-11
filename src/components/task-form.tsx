import { AiFill } from "./ai-fill";
import { PRIORITIES, SECTIONS, STATUSES, TASK_TYPES, TRIAGE, type Option } from "@/lib/tasks";

type Person = { id: string; name: string };
export type TaskFormValues = {
  id?: string;
  title?: string;
  description?: string | null;
  section?: string | null;
  status?: string;
  priority?: string;
  taskType?: string;
  dueStart?: string | null;
  dueEnd?: string | null;
  triage?: string | null;
  projectId?: string | null;
  assignees?: string[];
  collaborators?: string[];
  options?: string[];
};

const field = "min-h-12 w-full border-2 border-ink bg-card px-3 text-base disabled:opacity-70";

function Chips({
  name, items, selected, disabled,
}: { name: string; items: { id: string; name: string }[]; selected: string[]; disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <label key={i.id} className="cursor-pointer">
          <input type="checkbox" name={name} value={i.id} defaultChecked={selected.includes(i.id)} disabled={disabled} className="peer sr-only" />
          <span className="inline-flex min-h-10 items-center border-2 border-ink bg-card px-3 text-sm font-bold peer-checked:bg-accent peer-checked:text-[#111] peer-focus-visible:outline-3 peer-focus-visible:outline-blue">
            {i.name}
          </span>
        </label>
      ))}
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-bold">{label}</legend>
      {children}
    </fieldset>
  );
}

export function TaskForm({
  action, values = {}, people, options, projects, readOnly = false, children, submitLabel = "Save",
}: {
  action: (fd: FormData) => void | Promise<void>;
  values?: TaskFormValues;
  people: Person[];
  options: Option[];
  projects: { id: string; name: string }[];
  readOnly?: boolean;
  children?: React.ReactNode;
  submitLabel?: string;
}) {
  const of = (kind: string) => options.filter((o) => o.kind === kind);
  const sel = values.options ?? [];
  return (
    <form action={action} className="brut-card grid gap-6 p-4 md:p-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <label className="grid gap-1 text-sm font-bold">
        Task name
        <input name="title" defaultValue={values.title ?? ""} required disabled={readOnly} className={`${field} text-xl font-bold`} autoFocus={!values.id} />
      </label>
      {!values.id && !readOnly && <AiFill options={options} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-bold">
          Section
          <select name="section" defaultValue={values.section === undefined ? "product_backlog" : (values.section ?? "")} disabled={readOnly} className={field}>
            <option value="">No section</option>
            {SECTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Completed?
          <select name="status" defaultValue={values.status ?? "not_started"} disabled={readOnly} className={field}>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Due start
          <input name="dueStart" type="date" defaultValue={values.dueStart ?? ""} disabled={readOnly} className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Due (end)
          <input name="dueEnd" type="date" defaultValue={values.dueEnd ?? ""} disabled={readOnly} className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Priority
          <select name="priority" defaultValue={values.priority ?? "medium"} disabled={readOnly} className={field}>
            {PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Task type
          <select name="taskType" defaultValue={values.taskType ?? "default"} disabled={readOnly} className={field}>
            {TASK_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <Group label="Assignee">
        <Chips name="assignees" items={people} selected={values.assignees ?? []} disabled={readOnly} />
      </Group>
      <Group label="Collaborators">
        <Chips name="collaborators" items={people} selected={values.collaborators ?? []} disabled={readOnly} />
      </Group>
      <Group label="Department (Label)">
        <Chips name="options" items={of("label")} selected={sel} disabled={readOnly} />
      </Group>
      <Group label="Geographic region">
        <Chips name="options" items={of("region")} selected={sel} disabled={readOnly} />
      </Group>
      <Group label="Task weight">
        <Chips name="options" items={of("weight")} selected={sel} disabled={readOnly} />
      </Group>
      <Group label="Tags">
        <Chips name="options" items={of("tag")} selected={sel} disabled={readOnly} />
      </Group>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-bold">
          Project
          <select name="projectId" defaultValue={values.projectId ?? ""} disabled={readOnly} className={field}>
            <option value="">No project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          …or a new project
          <input name="newProject" placeholder="Project name" disabled={readOnly} className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          My list (Notion “Assignee_status”)
          <select name="triage" defaultValue={values.triage ?? ""} disabled={readOnly} className={field}>
            {TRIAGE.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <label className="grid gap-1 text-sm font-bold">
        Description (markdown)
        <textarea name="description" rows={10} defaultValue={values.description ?? ""} disabled={readOnly} className={`${field} py-2 font-mono text-sm`} />
      </label>

      {!readOnly && (
        <div className="flex flex-wrap gap-3">
          <button className="brut-btn">{submitLabel}</button>
          {children}
        </div>
      )}
    </form>
  );
}
