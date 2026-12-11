import type { TaskFilters } from "@/lib/task-queries";

type Opts = {
  people: { id: string; name: string }[];
  labels: string[];
  regions: string[];
  projects: { id: string; name: string }[];
};

const sel = "min-h-10 w-full border-2 border-ink bg-card px-3 text-sm sm:w-auto";

export function FilterBar({
  f, opts, sections, hidden = {}, extra,
}: { f: TaskFilters; opts: Opts; sections: { value: string; label: string }[]; hidden?: Record<string, string>; extra?: React.ReactNode }) {
  return (
    <form className="mb-4 grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="grid gap-1 text-xs font-bold">
        Search
        <input name="q" defaultValue={f.q ?? ""} placeholder="Task name" className={`${sel} sm:w-44`} />
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Status
        <select name="status" defaultValue={f.status} className={sel}>
          <option value="open">Open</option>
          <option value="done">Done</option>
          <option value="all">All</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Section
        <select name="section" defaultValue={f.section ?? ""} className={sel}>
          <option value="">All</option>
          <option value="none">No section</option>
          {sections.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Person
        <select name="person" defaultValue={f.person ?? ""} className={sel}>
          <option value="">Everyone</option>
          {opts.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Department
        <select name="dept" defaultValue={f.dept ?? ""} className={sel}>
          <option value="">All</option>
          {opts.labels.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Region
        <select name="region" defaultValue={f.region ?? ""} className={sel}>
          <option value="">All</option>
          {opts.regions.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold">
        Project
        <select name="project" defaultValue={f.project ?? ""} className={sel}>
          <option value="">All</option>
          {opts.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="overdue" value="1" defaultChecked={f.overdueOnly} className="size-5" /> Overdue only
      </label>
      {extra}
      <button className="brut-btn">Apply</button>
    </form>
  );
}
