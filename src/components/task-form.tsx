import {
  AlignLeft, CalendarDays, CircleDashed, Clock, Flag, Globe, Hash, ListChecks, Scale, Shapes, Target, User, Users, ChevronRight, ListFilter, Tag,
} from "lucide-react";
import { AiFill } from "./ai-fill";
import { AutoSaveForm } from "./autosave-form";
import { MultiSelect } from "./multi-select";
import { CreatableSelect, PillSelect, TitleInput } from "./task-inputs";
import { createOption, createProjectOption, createSectionOption } from "@/app/(app)/options/actions";
import { PRIORITIES, STATUSES, TASK_TYPES, TRIAGE, type Option } from "@/lib/tasks";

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
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

const ctl = "min-h-10 sm:min-h-8 w-full rounded border border-transparent bg-transparent px-1.5 text-sm hover:bg-accent focus:bg-accent disabled:opacity-100 disabled:hover:bg-transparent";
const fmt = (d?: Date | string | null) => (d ? new Date(d).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "");

function Row({ icon: Icon, label, children }: { icon: React.ComponentType<{ size?: number }>; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-2">
      <div className="flex items-center gap-2 pt-1 text-xs text-muted sm:min-h-8 sm:pt-0 sm:text-sm"><Icon size={16} /><span className="sm:truncate">{label}</span></div>
      <div className="flex min-h-10 min-w-0 items-center sm:min-h-8">{children}</div>
    </div>
  );
}

export function TaskForm({
  action, values = {}, people, options, projects, sections, readOnly = false, children, submitLabel = "Save",
}: {
  action: (fd: FormData) => void | Promise<void | { changed?: boolean }>;
  values?: TaskFormValues;
  people: Person[];
  sections: { value: string; label: string; color: string }[];
  options: Option[];
  projects: { id: string; name: string }[];
  readOnly?: boolean;
  children?: React.ReactNode;
  submitLabel?: string;
}) {
  const of = (kind: string) => options.filter((o) => o.kind === kind);
  const sel = values.options ?? [];
  const pick = (selected: string[]) => people.filter((p) => !p.name.startsWith("Unknown") || selected.includes(p.id));
  const isNew = !values.id;
  const sectionOpts = [{ value: "", label: "No section", color: "var(--accent)" }, ...sections.map((s) => ({ value: s.value, label: s.label, color: s.color }))];
  const statusColor: Record<string, string> = { not_started: "var(--accent)", in_progress: "#bcd6ea", done: "#bfe3c8" };
  const prioColor: Record<string, string> = { low: "var(--accent)", medium: "#efe0a0", high: "#f3c9a5" };
  const dateCtl = `${ctl} !w-auto`;

  return (
    <AutoSaveForm action={action} enabled={!isNew && !readOnly} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <TitleInput defaultValue={values.title ?? ""} disabled={readOnly} autoFocus={isNew} />
      {isNew && !readOnly && <AiFill options={options} />}

      <div className="grid gap-0.5">
        <Row icon={User} label="Assignee"><MultiSelect name="assignees" items={pick(values.assignees ?? [])} selected={values.assignees ?? []} disabled={readOnly} avatars placeholder="Empty" /></Row>
        <Row icon={ListFilter} label="Label"><MultiSelect name="options" tone="pink" items={of("label")} selected={sel} disabled={readOnly} placeholder="Empty" onCreate={createOption.bind(null, "label")} /></Row>
        <Row icon={Globe} label="Geographic Region"><MultiSelect name="options" tone="orange" items={of("region")} selected={sel} disabled={readOnly} placeholder="Empty" onCreate={createOption.bind(null, "region")} /></Row>
        <Row icon={CircleDashed} label="Completed?">
          <PillSelect name="status" defaultValue={values.status ?? "not_started"} disabled={readOnly} options={STATUSES.map((s) => ({ value: s.value, label: s.label, color: statusColor[s.value] }))} />
        </Row>
        <Row icon={ChevronRight} label="Section">
          <CreatableSelect pill name="section" defaultValue={values.section === undefined ? (sections.find((s) => s.value === "product_backlog") ?? sections[0])?.value ?? "" : (values.section ?? "")} disabled={readOnly} options={sectionOpts} onCreate={createSectionOption} createLabel="+ New section…" />
        </Row>
        <Row icon={Scale} label="Task Weight"><MultiSelect name="options" tone="orange" items={of("weight")} selected={sel} disabled={readOnly} placeholder="Empty" onCreate={createOption.bind(null, "weight")} /></Row>
        <Row icon={CalendarDays} label="Due">
          <input name="dueEnd" type="date" defaultValue={values.dueEnd ?? ""} disabled={readOnly} className={dateCtl} aria-label="Due date" />
        </Row>
        <Row icon={Target} label="Project">
          <CreatableSelect name="projectId" defaultValue={values.projectId ?? ""} disabled={readOnly} emptyLabel="Empty" options={projects.map((p) => ({ value: p.id, label: p.name }))} onCreate={createProjectOption} createLabel="+ New project…" />
        </Row>
        {!isNew && <Row icon={Clock} label="Created time"><span className="px-1.5 text-sm">{fmt(values.createdAt)}</span></Row>}
        {!isNew && <Row icon={Clock} label="Last edited time"><span className="px-1.5 text-sm">{fmt(values.updatedAt)}</span></Row>}

        <details className="group mt-1" open={isNew}>
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded px-1.5 py-1 text-sm text-muted hover:bg-accent">
            <ChevronRight size={14} className="transition-transform group-open:rotate-90" />
            <span className="group-open:hidden">More properties</span><span className="hidden group-open:inline">Fewer properties</span>
          </summary>
          <div className="mt-1 grid gap-0.5">
            <Row icon={Users} label="Collaborators"><MultiSelect name="collaborators" items={pick(values.collaborators ?? [])} selected={values.collaborators ?? []} disabled={readOnly} avatars placeholder="Empty" /></Row>
            <Row icon={Hash} label="Tags"><MultiSelect name="options" tone="blue" items={of("tag")} selected={sel} disabled={readOnly} placeholder="Empty" onCreate={createOption.bind(null, "tag")} /></Row>
            <Row icon={Flag} label="Priority">
              <PillSelect name="priority" defaultValue={values.priority ?? "medium"} disabled={readOnly} options={PRIORITIES.map((s) => ({ value: s.value, label: s.label, color: prioColor[s.value] }))} />
            </Row>
            <Row icon={Shapes} label="Task type">
              <select name="taskType" defaultValue={values.taskType ?? "default"} disabled={readOnly} className={`${ctl} !w-auto`} aria-label="Task type">
                {TASK_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Row>
            <Row icon={CalendarDays} label="Due start"><input name="dueStart" type="date" defaultValue={values.dueStart ?? ""} disabled={readOnly} className={dateCtl} aria-label="Due start" /></Row>
            <Row icon={ListChecks} label="My list">
              <select name="triage" defaultValue={values.triage ?? ""} disabled={readOnly} className={`${ctl} !w-auto`} aria-label="My list">
                {TRIAGE.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Row>
            {!readOnly && <Row icon={Tag} label="New project"><input name="newProject" placeholder="Create and use a new project" className={ctl} /></Row>}
          </div>
        </details>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-center gap-2 text-sm font-medium"><AlignLeft size={16} className="text-muted" /> Text</div>
        <textarea
          name="description" rows={isNew ? 6 : 5} defaultValue={values.description ?? ""} disabled={readOnly} placeholder="Add details (markdown)"
          className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-sm hover:bg-accent focus:bg-accent disabled:opacity-100 disabled:hover:bg-transparent"
        />
      </div>

      {!readOnly && (isNew || children) && (
        <div className="flex flex-wrap items-center gap-3">
          {isNew && <button className="brut-btn">{submitLabel}</button>}
          {children}
        </div>
      )}
    </AutoSaveForm>
  );
}
