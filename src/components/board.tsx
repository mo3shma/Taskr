"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, closestCenter, closestCorners, pointerWithin, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, ArrowUpDown, Maximize2, Plus } from "lucide-react";
import { type BoardSection, type BoardTask, type ColumnDef } from "@/lib/tasks";
import { readableText } from "@/lib/color";
import { SectionMenu } from "@/components/section-menu";
import { addSection, createTask, moveTask, saveColumnOrder, setTaskStatus } from "@/app/(app)/board/actions";

type SortMode = "created" | "created_old" | "due" | "priority" | "manual";
const SORTS: { value: SortMode; label: string }[] = [
  { value: "created", label: "Newest first" },
  { value: "created_old", label: "Oldest first" },
  { value: "due", label: "Due date" },
  { value: "priority", label: "Priority" },
  { value: "manual", label: "Manual order" },
];
const PRIO = { high: 0, medium: 1, low: 2 } as const;
function sortTasks(list: BoardTask[], mode: SortMode): BoardTask[] {
  const a = [...list];
  if (mode === "created") a.sort((x, y) => y.createdTs - x.createdTs);
  else if (mode === "created_old") a.sort((x, y) => x.createdTs - y.createdTs);
  else if (mode === "due") a.sort((x, y) => (x.dueEnd ?? "9999").localeCompare(y.dueEnd ?? "9999") || y.createdTs - x.createdTs);
  else if (mode === "priority") a.sort((x, y) => PRIO[x.priority] - PRIO[y.priority] || y.createdTs - x.createdTs);
  else a.sort((x, y) => x.position - y.position);
  return a;
}
const SORT_KEY = "taskr-section-sort";
const subscribeSort = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener("taskr-sort", cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener("taskr-sort", cb); }; };
function useSectionSorts(): [Record<string, SortMode>, (section: string, mode: SortMode) => void] {
  const raw = useSyncExternalStore(subscribeSort, () => localStorage.getItem(SORT_KEY) ?? "", () => "");
  let map: Record<string, SortMode> = {};
  try { map = raw ? JSON.parse(raw) : {}; } catch { /* ignore */ }
  return [map, (section, mode) => { localStorage.setItem(SORT_KEY, JSON.stringify({ ...map, [section]: mode })); window.dispatchEvent(new Event("taskr-sort")); }];
}

function Card({ task, color, onStatus }: { task: BoardTask; color: string; onStatus: (id: string, status: BoardTask["status"]) => void }) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: "card", section: task.section },
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1,
        borderWidth: 2, borderColor: color,
      }}
      {...attributes}
      {...listeners}
      className="brut-card cursor-pointer touch-manipulation p-3 hover:bg-accent/40"
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button")) router.push(`/tasks/${task.id}`); }}
      data-overdue={task.overdue || undefined}
    >
      <Link href={`/tasks/${task.id}`} className={`block font-medium leading-snug ${task.status === "done" ? "text-muted" : ""}`} draggable={false}>
        {task.title}
      </Link>
      <div className="mt-2 flex gap-2 text-xs font-medium">
        <button
          type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => onStatus(task.id, task.status === "in_progress" ? "not_started" : "in_progress")}
          disabled={task.status === "done"} aria-pressed={task.status === "in_progress"}
          title={task.status === "in_progress" ? "In progress. Click to stop" : "Mark in progress"}
          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 disabled:opacity-40 ${task.status === "in_progress" ? "border-transparent bg-[#f5c242] text-[#111]" : "border-ink/40 text-muted hover:bg-accent"}`}
        ><Check size={13} /> In progress</button>
        <button
          type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => onStatus(task.id, task.status === "done" ? "not_started" : "done")}
          aria-pressed={task.status === "done"} title={task.status === "done" ? "Completed. Click to reopen" : "Mark complete"}
          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 ${task.status === "done" ? "border-transparent bg-emerald-600 text-white" : "border-ink/40 text-muted hover:bg-accent"}`}
        ><Check size={13} /> Complete</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-xs">
        {task.overdue && (
          <span className="rounded bg-[#f4c7c3] px-1.5 font-medium text-[#5d1715]">
            Overdue {task.overdueDays}d
          </span>
        )}
        <span className="rounded bg-accent px-1.5">{task.priority}</span>
        {task.labels && <span className="rounded bg-pink px-1.5 text-[#111]">{task.labels}</span>}
        {task.project && <span className="rounded bg-blue px-1.5 text-[#111]">{task.project}</span>}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-2 font-mono text-xs">
        <div>
          <dt className={task.overdue ? "" : "text-muted"}>Created</dt>
          <dd>{task.createdAt}</dd>
        </div>
        <div>
          <dt className={task.overdue ? "" : "text-muted"}>Due</dt>
          <dd>{task.dueEnd ?? "none"}</dd>
        </div>
      </dl>
      {task.assignee && <div className={`mt-2 text-sm ${task.overdue ? "" : "text-muted"}`}>{task.assignee}</div>}
    </div>
  );
}

function DropChip({ section }: { section: ColumnDef }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${section.value}`, data: { section: section.value } });
  return (
    <div ref={setNodeRef} data-drop={`col:${section.value}`} className={`shrink-0 rounded-full border-2 px-3 py-2 text-sm font-bold ${isOver ? "scale-105 ring-2 ring-ink" : ""}`} style={{ background: section.color, borderColor: section.color }}>
      {section.label}
    </div>
  );
}

function Column({
  section, tasks, canEdit, onAdd, onStatus, className, all, sort, onSort,
}: {
  section: ColumnDef; tasks: BoardTask[]; canEdit: boolean; all: ColumnDef[]; sort: SortMode; onSort: (m: SortMode) => void;
  onAdd: (s: BoardSection, title: string) => void; onStatus: (id: string, status: BoardTask["status"]) => void; className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${section.value}`, data: { section: section.value } });
  const { setNodeRef: setSortRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: `sec:${section.value}`, data: { type: "column" }, disabled: !canEdit });
  const [adding, setAdding] = useState(false);
  return (
    <section
      ref={setSortRef}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.6 : 1, zIndex: isDragging ? 20 : undefined }}
      className={`flex shrink-0 flex-col gap-2 ${className ?? ""}`} aria-label={section.label} data-drop={`col:${section.value}`}
    >
      <header className="group sticky top-0 z-10 flex items-center justify-between rounded-md px-2 py-1.5" style={{ background: section.color, color: readableText(section.color) }}>
        <div className="flex min-w-0 items-center gap-1">
          {canEdit && (
            <button type="button" aria-label={`Drag to move the ${section.label} section`} title="Drag to reorder sections" {...attributes} {...listeners}
              className="hidden size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded opacity-70 hover:bg-black/10 active:cursor-grabbing md:flex">
              <GripVertical size={16} />
            </button>
          )}
          <h2 className="truncate font-bold">{section.label}</h2>
        </div>
        <span className="flex items-center gap-2 text-sm">
          <label className="relative flex size-7 cursor-pointer items-center justify-center rounded hover:bg-black/10" title={`Sort: ${SORTS.find((x) => x.value === sort)?.label}`}>
            <ArrowUpDown size={15} aria-hidden />
            <select aria-label={`Sort ${section.label}`} value={sort} onChange={(e) => onSort(e.target.value as SortMode)} className="absolute inset-0 cursor-pointer opacity-0">
              {SORTS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
          </label>
          <b>{tasks.length}</b>
          {canEdit && section.value !== "none" && <SectionMenu section={section} others={all.filter((c) => c.value !== section.value && c.value !== "none")} count={tasks.length} />}
        </span>
      </header>
      {canEdit &&
        (adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
              if (title) onAdd(section.value, title);
              setAdding(false);
            }}
          >
            <input
              name="title" autoFocus placeholder="Task title, then Enter"
              onBlur={() => setAdding(false)}
              className="min-h-10 w-full border-2 border-ink bg-card px-3"
            />
            <Link
              href={`/tasks/new?section=${section.value === "none" ? "" : section.value}`}
              onMouseDown={(e) => e.preventDefault()}
              className="mt-1 inline-flex min-h-10 items-center font-mono text-sm underline"
            >
              Expand: all attributes
            </Link>
          </form>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => setAdding(true)} className="flex min-h-10 flex-1 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted hover:bg-accent">
              <Plus size={16} /> New task
            </button>
            <a
              href={`/tasks/new?section=${section.value === "none" ? "" : section.value}`}
              aria-label={`New ${section.label} task with all attributes`}
              title="Open full form"
              className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-accent"
            >
              <Maximize2 size={18} />
            </a>
          </div>
        ))}
      <div ref={setNodeRef} className={`flex min-h-24 flex-1 flex-col gap-3 p-1 ${isOver ? "outline-2 outline-dashed outline-ink" : ""}`}>
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => <Card key={t.id} task={t} color={section.color} onStatus={onStatus} />)}
        </SortableContext>
      </div>
    </section>
  );
}

export function Board({
  initial, canEdit: canEditProp, meId, people, labels, columnOrder, columns, readOnly = false,
}: { initial: BoardTask[]; canEdit: boolean; meId: string; people: { id: string; name: string }[]; labels: string[]; columnOrder: string[]; columns: ColumnDef[]; readOnly?: boolean }) {
  const canEdit = canEditProp && !readOnly;
  const router = useRouter();
  const [newSection, setNewSection] = useState<string | null>(null);
  const [tasks, setTasks] = useState(initial);
  const [prev, setPrev] = useState(initial);
  const [active, setActive] = useState<BoardTask | null>(null);
  const [tab, setTab] = useState<BoardSection>(columns.find((c) => c.value !== "none")?.value ?? "none");
  const [toast, setToast] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  // On desktop the board is ONE scroll area that fills the rest of the screen to the bottom edge: one vertical and one
  // horizontal scrollbar for the whole board (column headers stay pinned). The -mb-10 above cancels the page's bottom padding.
  useEffect(() => {
    const fit = () => {
      const el = scrollRef.current;
      if (!el) return;
      if (window.matchMedia("(min-width: 768px)").matches) el.style.height = `${Math.max(320, window.innerHeight - el.getBoundingClientRect().top)}px`;
      else el.style.height = "";
    };
    fit();
    window.addEventListener("resize", fit);
    const ro = new ResizeObserver(fit);
    if (scrollRef.current?.parentElement) ro.observe(scrollRef.current.parentElement);
    return () => { window.removeEventListener("resize", fit); ro.disconnect(); };
  }, []);
  const [hideDone, setHideDone] = useState(true);
  const [mine, setMine] = useState(false);
  const [who, setWho] = useState("");
  const [dept, setDept] = useState("");
  const [q, setQ] = useState("");
  const [, start] = useTransition();
  const [sorts, setSort] = useSectionSorts();
  const modeOf = (v: string): SortMode => sorts[v] ?? "created";
  const [order, setOrder] = useState<string[]>(() => {
    const known = columns.map((c) => c.value);
    const saved = columnOrder.filter((v) => known.includes(v));
    return [...saved, ...known.filter((v) => !saved.includes(v))];
  });
  const cols = [...order.filter((v) => columns.some((c) => c.value === v)), ...columns.map((c) => c.value).filter((v) => !order.includes(v))]
    .map((v) => columns.find((c) => c.value === v)!);
  const collision: CollisionDetection = (args) => {
    if (args.active.data.current?.type === "column") {
      return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith("sec:")) });
    }
    const pool = args.droppableContainers.filter((c) => !String(c.id).startsWith("sec:"));
    // The pointer decides. A card under it wins; else the column / drop chip under it (found from the DOM, because
    // dnd-kit measures empty columns as 0px high on a very large board).
    const pc = args.pointerCoordinates;
    if (pc) {
      const cardHits = pointerWithin({ ...args, droppableContainers: pool.filter((c) => !String(c.id).startsWith("col:")) });
      if (cardHits.length) return closestCorners({ ...args, droppableContainers: pool.filter((c) => cardHits.some((h) => h.id === c.id)) });
      const el = document.elementsFromPoint(pc.x, pc.y).find((n) => n.hasAttribute("data-drop"));
      const id = el?.getAttribute("data-drop");
      const found = id ? pool.find((c) => c.id === id) : undefined;
      if (found) return [{ id: found.id, data: { droppableContainer: found, value: 0 } }];
    }
    return closestCorners({ ...args, droppableContainers: pool });
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  // Re-sync with server data after a revalidation.
  if (prev !== initial) {
    setPrev(initial);
    setTasks(initial);
  }

  const visible = (t: BoardTask) =>
    (!hideDone || !(t.status === "done" && t.section === "done")) &&
    (!mine || t.people.includes(meId)) &&
    (!who || t.people.includes(who)) &&
    (!dept || t.labelNames.includes(dept)) &&
    (!q || t.title.toLowerCase().includes(q.toLowerCase()));
  // Drag math uses all tasks in a column; only rendering is filtered.
  const bySection = (s: BoardSection) => tasks.filter((t) => t.section === s).sort((a, b) => a.position - b.position);
  const shown = (s: BoardSection) => sortTasks(bySection(s).filter(visible), modeOf(s));

  function onStatus(id: string, status: BoardTask["status"]) {
    const oldSection = tasks.find((t) => t.id === id)?.section ?? null;
    const secLabel = (v: string | null) => columns.find((c) => c.value === (v ?? "none"))?.label ?? "No section";
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t)));
    start(async () => {
      try {
        const r = await setTaskStatus({ id, status });
        if (status === "done") {
          setToast(r.section !== oldSection ? `Completed. Automation moved it to ${secLabel(r.section)}.` : `Completed. No automation moved it: the UAT rule only applies in Sprint Backlog, Product Backlog or In Progress (this task is in ${secLabel(r.section)}).`);
          setTimeout(() => setToast(""), 6000);
        }
        setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status: r.status as BoardTask["status"], section: (r.section ?? t.section) as BoardSection } : t)));
      } catch {
        setTasks(initial);
      }
    });
  }

  function onDragStart(e: DragStartEvent) {
    if (e.active.data.current?.type === "column") return;
    setActive(tasks.find((t) => t.id === e.active.id) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    if (!canEdit || !e.over) return;
    if (e.active.data.current?.type === "column") {
      const curOrder = cols.map((c) => c.value);
      const from = curOrder.indexOf(String(e.active.id).slice(4));
      const to = curOrder.indexOf(String(e.over.id).slice(4));
      if (from < 0 || to < 0 || from === to) return;
      const next = arrayMove(curOrder, from, to);
      setOrder(next);
      start(async () => { await saveColumnOrder(next); });
      return;
    }
    const id = String(e.active.id);
    const overId = String(e.over.id);
    const moving = tasks.find((t) => t.id === id);
    if (!moving || id === overId) return;

    let target: BoardSection;
    let overTask: BoardTask | undefined;
    if (overId.startsWith("col:")) target = overId.slice(4) as BoardSection;
    else {
      overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      target = overTask.section;
    }
    if (moving.section === target && modeOf(target) !== "manual") { setToast("This section is sorted automatically. Choose Manual order from its sort button to reorder by hand."); setTimeout(() => setToast(""), 4000); return; }
    const manual = modeOf(target) === "manual";
    const col = bySection(target).filter((t) => t.id !== id);
    let index = overTask && manual ? col.findIndex((t) => t.id === overTask!.id) : col.length;
    if (overTask && manual && moving.section === target && moving.position < overTask.position) index += 1;
    const before = col[index - 1]?.position;
    const after = col[index]?.position;
    const position =
      before === undefined && after === undefined ? 1000
      : before === undefined ? after! - 1000
      : after === undefined ? before + 1000
      : (before + after) / 2;

    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, section: target, position, status: target === "done" ? "done" : t.status } : t)));
    start(async () => {
      try {
        await moveTask({ id, section: target, position });
      } catch {
        setTasks(initial);
      }
    });
  }

  function onAdd(section: BoardSection, title: string) {
    start(async () => {
      await createTask({ title, section });
    });
  }

  return (
    <div className="md:-mb-10">
      <h1 className="mb-4 text-2xl font-bold">Tasks</h1>

      <div className="mb-4 grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <label className="grid gap-1 text-xs font-bold">
          Search
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Task name" className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm sm:w-44" />
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Person
          <select value={who} onChange={(e) => setWho(e.target.value)} className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm sm:w-auto">
            <option value="">Everyone</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">
          Department
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm sm:w-auto">
            <option value="">All</option>
            {labels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <button type="button" aria-pressed={mine} onClick={() => setMine((v) => !v)} className={`min-h-10 border-2 border-ink px-3 font-bold ${mine ? "bg-accent text-ink" : "bg-card"}`}>
          Mine
        </button>
        <button type="button" aria-pressed={hideDone} onClick={() => setHideDone((v) => !v)} className={`min-h-10 border-2 border-ink px-3 font-bold ${hideDone ? "bg-accent text-ink" : "bg-card"}`}>
          Hide completed
        </button>
      </div>

      {/* Mobile: one section at a time */}
      <div className="mb-3 md:hidden">
        <select
          aria-label="Section" value={tab} onChange={(e) => setTab(e.target.value as typeof tab)}
          className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm font-semibold"
          style={{ borderColor: columns.find((c) => c.value === tab)?.color }}
        >
          {cols.map((s) => <option key={s.value} value={s.value}>{s.label} ({shown(s.value).length})</option>)}
        </select>
      </div>

      {toast && <div role="status" className="fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-lg bg-[#111] px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}
      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <SortableContext items={cols.map((c) => `sec:${c.value}`)} strategy={horizontalListSortingStrategy}>
        <div ref={scrollRef} className="flex gap-4 md:overflow-auto">
          {cols.map((s) => (
            <Column
              key={s.value} section={s} all={cols} tasks={shown(s.value)} sort={modeOf(s.value)} onSort={(m) => setSort(s.value, m)} canEdit={canEdit} onAdd={onAdd} onStatus={onStatus}
              className={tab === s.value ? "w-full md:min-w-[17rem] md:flex-1" : "hidden md:flex md:min-w-[17rem] md:flex-1"}
            />
          ))}
          {canEdit && (
            <div className="hidden w-60 shrink-0 md:block">
              {newSection === null ? (
                <button type="button" onClick={() => setNewSection("")} className="flex min-h-9 w-full items-center gap-1 rounded-md border border-dashed border-ink/40 px-3 text-sm font-medium text-muted hover:bg-accent">
                  + Add section
                </button>
              ) : (
                <form
                  className="grid gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = newSection.trim();
                    if (!name) return setNewSection(null);
                    start(async () => {
                      const r = await addSection(name);
                      if (r.ok) { setNewSection(null); router.refresh(); } else setToast(r.error ?? "Could not add the section");
                    });
                  }}
                >
                  <input autoFocus value={newSection} onChange={(e) => setNewSection(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setNewSection(null)} maxLength={60} placeholder="Section name" className="min-h-9 w-full rounded-md border border-ink bg-card px-2 text-sm" />
                  <div className="flex gap-2"><button className="brut-btn !min-h-8 !px-3 !py-0 text-sm">Add</button><button type="button" onClick={() => setNewSection(null)} className="px-2 text-sm text-muted">Cancel</button></div>
                </form>
              )}
            </div>
          )}
        </div>
        </SortableContext>
        {active && canEdit && (
          <div className="fixed inset-x-0 top-0 z-40 border-b border-ink/20 bg-bg/95 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:hidden">
            <p className="mb-1 text-xs font-semibold text-muted">Drop on a section to move the task</p>
            <div className="flex gap-2 overflow-x-auto pb-1">{cols.filter((c) => c.value !== active.section).map((c) => <DropChip key={c.value} section={c} />)}</div>
          </div>
        )}
        <DragOverlay>
          {active && <div className="brut-card rotate-1 p-3 font-medium shadow-xl">{active.title}</div>}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
