import Link from "next/link";
import { FilterBar } from "@/components/filter-bar";
import { currentBoardId } from "@/lib/boards";
import { filterOptions, parseFilters, type RawParams } from "@/lib/filters";
import { isOverdue, tasksInRange } from "@/lib/task-queries";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";
import { requireUser } from "@/lib/session";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function CalendarPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireUser();
  const sp = await searchParams;
  const boardId = await currentBoardId();
  const f = { ...parseFilters(sp), boardId };
  const by = one(sp.by) === "created" ? "created" : "due";
  const m = /^\d{4}-\d{2}$/.test(one(sp.m) ?? "") ? one(sp.m)! : iso(new Date()).slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const next = new Date(Date.UTC(y, mo, 1));
  const prev = new Date(Date.UTC(y, mo - 2, 1));
  const startPad = (first.getUTCDay() + 6) % 7; // Monday first
  const days = Math.round((next.getTime() - first.getTime()) / 86400000);
  const cells = Math.ceil((startPad + days) / 7) * 7;

  const columns = withNone(await getSections(boardId));
  const [opts, rows] = await Promise.all([
    filterOptions(boardId),
    tasksInRange(by, iso(first), iso(next), { ...f, status: sp.status ? f.status : "all" }),
  ]);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = by === "due" ? r.dueEnd! : r.createdAt;
    byDay.set(key, [...(byDay.get(key) ?? []), r]);
  }

  const link = (mm: Date, b = by) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) { const x = one(v); if (x && k !== "m" && k !== "by") q.set(k, x); }
    q.set("m", iso(mm).slice(0, 7)); q.set("by", b);
    return `/calendar?${q}`;
  };
  const today = iso(new Date());

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{first.toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</h1>
        <Link className="brut-btn" href={link(prev)}>Prev</Link>
        <Link className="brut-btn" href={link(new Date())}>Today</Link>
        <Link className="brut-btn" href={link(next)}>Next</Link>
        <Link className={`brut-btn ${by === "due" ? "" : "!bg-card"}`} href={link(first, "due")}>By due date</Link>
        <Link className={`brut-btn ${by === "created" ? "" : "!bg-card"}`} href={link(first, "created")}>By created date</Link>
      </div>
      <FilterBar f={f} opts={opts} sections={columns.slice(1)} hidden={{ m, by }} />

      <div className="grid grid-cols-7 border-2 border-ink bg-card text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="border-b-2 border-ink p-2 text-center font-mono font-bold">{d}</div>
        ))}
        {Array.from({ length: cells }, (_, i) => {
          const dayNum = i - startPad + 1;
          const inMonth = dayNum >= 1 && dayNum <= days;
          const date = inMonth ? iso(new Date(Date.UTC(y, mo - 1, dayNum))) : "";
          const items = date ? (byDay.get(date) ?? []) : [];
          return (
            <div key={i} className={`min-h-24 border-b border-r border-ink/40 p-1 ${inMonth ? "" : "bg-ink/10"} ${date === today ? "outline-3 -outline-offset-3 outline-blue" : ""}`}>
              {inMonth && <div className="font-mono text-muted">{dayNum}</div>}
              <ul className="grid gap-1">
                {items.slice(0, 4).map((r) => {
                  const col = columns.find((c) => c.value === (r.section ?? "none"));
                  const over = isOverdue(r);
                  return (
                    <li key={r.id}>
                      <Link
                        href={`/tasks/${r.id}`}
                        className="block truncate border-2 border-ink px-1 font-bold text-[#111]"
                        style={{ background: over ? "#ff5c5c" : col?.color }}
                        title={r.title}
                      >
                        {r.title}
                      </Link>
                    </li>
                  );
                })}
                {items.length > 4 && (
                  <li className="font-mono text-muted">+{items.length - 4} more</li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
