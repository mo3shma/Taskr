import { MONTH_NAMES, type RoadmapItem } from "@/lib/roadmap";

const STATUS_COLOR: Record<string, string> = { planned: "#8e6bd8", active: "#2fbf71", done: "#1fb5a8", dropped: "#9a9a9a" };

function span(i: RoadmapItem): [number, number] {
  if (i.periodType === "year") return [1, 12];
  if (i.periodType === "quarter") return [(i.period - 1) * 3 + 1, (i.period - 1) * 3 + 3];
  return [i.period, i.period];
}
export const pctOf = (i: RoadmapItem) => (i.total ? Math.round((i.done / i.total) * 100) : i.status === "done" ? 100 : 0);

/** Year timeline: one row per plan item, bar spans its period, filled part = task progress. */
export function RoadmapGantt({ items, year }: { items: RoadmapItem[]; year: number }) {
  const now = new Date();
  const todayPos = now.getFullYear() === year ? ((now.getMonth() + (now.getDate() - 1) / 31) / 12) * 100 : null;
  const rows = [...items].filter((i) => i.status !== "dropped").sort((a, b) => span(a)[0] - span(b)[0] || span(b)[1] - span(a)[1]);
  return (
    <section className="brut-card grid gap-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Timeline {year}</h2>
        <div className="flex flex-wrap gap-3 text-xs">
          {Object.entries(STATUS_COLOR).filter(([s]) => s !== "dropped").map(([s, c]) => <span key={s} className="flex items-center gap-1"><span className="inline-block size-3 border border-ink" style={{ background: c }} />{s}</span>)}
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[10rem_1fr] gap-2">
            <div />
            <div className="grid grid-cols-12 border-b-2 border-ink font-mono text-[10px] uppercase">
              {MONTH_NAMES.map((m) => <div key={m} className="border-l border-ink/20 px-1">{m}</div>)}
            </div>
          </div>
          {rows.length === 0 && <p className="py-3 font-mono text-sm text-muted">No plan items yet. Add one below or let the AI draft a roadmap.</p>}
          {rows.map((i) => {
            const [a, b] = span(i);
            const pct = pctOf(i);
            return (
              <div key={i.id} className="grid grid-cols-[10rem_1fr] items-center gap-2 border-b border-ink/10 py-1">
                <div className="truncate text-xs font-bold" title={i.title}>{i.title}</div>
                <div className="relative h-6" style={{ backgroundImage: "repeating-linear-gradient(90deg, transparent 0 calc(100%/12 - 1px), rgba(128,128,128,.2) calc(100%/12 - 1px) calc(100%/12))" }}>
                  <div className="absolute inset-y-0.5 overflow-hidden border-2 border-ink" style={{ left: `${((a - 1) / 12) * 100}%`, width: `${((b - a + 1) / 12) * 100}%`, background: `${STATUS_COLOR[i.status]}55` }} title={`${i.title}: ${pct}%`}>
                    <div className="h-full" style={{ width: `${pct}%`, background: STATUS_COLOR[i.status] }} />
                    <span className="absolute inset-0 flex items-center px-1 font-mono text-[10px] font-bold text-[#111]">{pct}%</span>
                  </div>
                  {todayPos != null && <div className="pointer-events-none absolute inset-y-[-4px] w-0.5 bg-[#e5484d]" style={{ left: `${todayPos}%` }} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {todayPos != null && <p className="text-xs text-muted"><span className="mr-1 inline-block h-3 w-0.5 bg-[#e5484d] align-middle" />Today</p>}
    </section>
  );
}
