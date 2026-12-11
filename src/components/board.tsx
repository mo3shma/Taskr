"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Maximize2, Plus } from "lucide-react";
import { BOARD_COLUMNS, type BoardSection, type BoardTask } from "@/lib/tasks";
import { createTask, moveTask } from "@/app/(app)/board/actions";

function Card({ task }: { task: BoardTask }) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { section: task.section },
  });
  const color = BOARD_COLUMNS.find((s) => s.value === task.section)?.color ?? "var(--ink)";
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1,
        borderLeftWidth: 3, borderLeftColor: color,
      }}
      {...attributes}
      {...listeners}
      className="brut-card cursor-pointer touch-manipulation p-3 hover:bg-accent/40"
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/tasks/${task.id}`); }}
      data-overdue={task.overdue || undefined}
    >
      <Link href={`/tasks/${task.id}`} className="block font-medium leading-snug" draggable={false}>
        {task.title}
      </Link>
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

function Column({
  section, tasks, canEdit, onAdd, className,
}: {
  section: (typeof BOARD_COLUMNS)[number]; tasks: BoardTask[]; canEdit: boolean;
  onAdd: (s: BoardSection, title: string) => void; className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${section.value}`, data: { section: section.value } });
  const [adding, setAdding] = useState(false);
  return (
    <section className={`flex shrink-0 flex-col gap-2 ${className ?? ""}`} aria-label={section.label}>
      <header className="flex items-center justify-between rounded-md px-3 py-1.5" style={{ background: section.color }}>
        <h2 className="font-bold text-[#111]">{section.label}</h2>
        <span className="flex items-center gap-2 text-sm text-[#111]">
          {tasks.some((t) => t.overdue) && <span className="rounded bg-[#f4c7c3] px-1.5 text-xs font-medium text-[#5d1715]">{tasks.filter((t) => t.overdue).length} overdue</span>}
          <b>{tasks.length}</b>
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
            <Link
              href={`/tasks/new?section=${section.value === "none" ? "" : section.value}`}
              aria-label={`New ${section.label} task with all attributes`}
              title="Open full form"
              className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-accent"
            >
              <Maximize2 size={18} />
            </Link>
          </div>
        ))}
      <div ref={setNodeRef} className={`flex min-h-24 flex-1 flex-col gap-3 p-1 ${isOver ? "outline-2 outline-dashed outline-ink" : ""}`}>
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => <Card key={t.id} task={t} />)}
        </SortableContext>
      </div>
    </section>
  );
}

export function Board({
  initial, canEdit, meId, people, labels,
}: { initial: BoardTask[]; canEdit: boolean; meId: string; people: { id: string; name: string }[]; labels: string[] }) {
  const [tasks, setTasks] = useState(initial);
  const [prev, setPrev] = useState(initial);
  const [active, setActive] = useState<BoardTask | null>(null);
  const [tab, setTab] = useState<BoardSection>("sprint_backlog");
  const [hideDone, setHideDone] = useState(true);
  const [mine, setMine] = useState(false);
  const [who, setWho] = useState("");
  const [dept, setDept] = useState("");
  const [q, setQ] = useState("");
  const [, start] = useTransition();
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
    (!hideDone || t.status !== "done") &&
    (!mine || t.people.includes(meId)) &&
    (!who || t.people.includes(who)) &&
    (!dept || t.labelNames.includes(dept)) &&
    (!q || t.title.toLowerCase().includes(q.toLowerCase()));
  // Drag math uses all tasks in a column; only rendering is filtered.
  const bySection = (s: BoardSection) => tasks.filter((t) => t.section === s).sort((a, b) => a.position - b.position);
  const shown = (s: BoardSection) => bySection(s).filter(visible);

  function onDragStart(e: DragStartEvent) {
    setActive(tasks.find((t) => t.id === e.active.id) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    if (!canEdit || !e.over) return;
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
    const col = bySection(target).filter((t) => t.id !== id);
    let index = overTask ? col.findIndex((t) => t.id === overTask!.id) : col.length;
    if (overTask && moving.section === target && moving.position < overTask.position) index += 1;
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
    <div>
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
        <button type="button" aria-pressed={mine} onClick={() => setMine((v) => !v)} className={`min-h-10 border-2 border-ink px-3 font-bold ${mine ? "bg-accent text-[#111]" : "bg-card"}`}>
          Mine
        </button>
        <button type="button" aria-pressed={hideDone} onClick={() => setHideDone((v) => !v)} className={`min-h-10 border-2 border-ink px-3 font-bold ${hideDone ? "bg-accent text-[#111]" : "bg-card"}`}>
          Hide completed
        </button>
      </div>

      {/* Mobile: one section at a time */}
      <div className="mb-3 md:hidden">
        <select
          aria-label="Section" value={tab} onChange={(e) => setTab(e.target.value as typeof tab)}
          className="min-h-10 w-full border-2 border-ink bg-card px-3 text-sm font-semibold"
          style={{ borderLeftWidth: 8, borderLeftColor: BOARD_COLUMNS.find((c) => c.value === tab)?.color }}
        >
          {BOARD_COLUMNS.map((s) => <option key={s.value} value={s.value}>{s.label} ({shown(s.value).length})</option>)}
        </select>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="flex gap-4 md:overflow-x-auto md:pb-6">
          {BOARD_COLUMNS.map((s) => (
            <Column
              key={s.value} section={s} tasks={shown(s.value)} canEdit={canEdit} onAdd={onAdd}
              className={tab === s.value ? "w-full md:min-w-[17rem] md:flex-1" : "hidden md:flex md:min-w-[17rem] md:flex-1"}
            />
          ))}
        </div>
        <DragOverlay>
          {active && <div className="brut-card p-3 font-bold">{active.title}</div>}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
