import { AiFill } from "./ai-fill";
import { MultiSelect } from "./multi-select";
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

const field = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm disabled:opacity-70";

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
  const pick = (selected: string[]) => people.filter((p) => !p.name.startsWith("Unknown") || selected.includes(p.id));
  return (
    <form action={action} className="brut-card grid gap-4 p-4 md:p-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <label className="grid gap-1 text-sm font-bold">
        Task name
        <input name="title" defaultValue={values.title ?? ""} required disabled={readOnly} className={`${field} text-lg font-bold`} autoFocus={!values.id} />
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
        <MultiSelect name="assignees" items={pick(values.assignees ?? [])} selected={values.assignees ?? []} disabled={readOnly} avatars placeholder="Select assignees" />
      </Group>
      <Group label="Collaborators">
        <MultiSelect name="collaborators" items={pick(values.collaborators ?? [])} selected={values.collaborators ?? []} disabled={readOnly} avatars placeholder="Select collaborators" />
      </Group>
      <Group label="Department (Label)">
        <MultiSelect name="options" items={of("label")} selected={sel} disabled={readOnly} placeholder="Select department" />
      </Group>
      <Group label="Geographic region">
        <MultiSelect name="options" items={of("region")} selected={sel} disabled={readOnly} placeholder="Select regions" />
      </Group>
      <Group label="Task weight">
        <MultiSelect name="options" items={of("weight")} selected={sel} disabled={readOnly} placeholder="Select weight" />
      </Group>
      <Group label="Tags">
        <MultiSelect name="options" items={of("tag")} selected={sel} disabled={readOnly} placeholder="Select tags" />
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
