"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, Copy, GripVertical, MoreHorizontal, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { addDays, shortDate } from "@/lib/domain/dates";
import { LIMITS } from "@/lib/config";
import type { Task } from "@/lib/types";
import { DropMenu, Modal } from "../ui/overlay";
import { Button, cn, Field } from "../ui/primitives";
import { useTaskActions } from "./task-actions";

function TaskRow({ task, actions, sortable }: { task: Task; actions: ReturnType<typeof useTaskActions>; sortable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveDate, setMoveDate] = useState(addDays(task.date, 1));
  const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: task.id, data: { date: task.date }, disabled: !sortable || editing });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const temp = task.id.startsWith("temp-");

  const commit = () => {
    const t = draft.trim();
    setEditing(false);
    if (t && t !== task.title) actions.patch.mutate({ id: task.id, title: t });
    else setDraft(task.title);
  };

  return (
    <li ref={setNodeRef} style={style} className={cn("group relative flex min-h-11 items-center gap-2 rounded-[12px] bg-surface-2 py-1.5 pl-1.5 pr-1 md:gap-1 md:pl-1", isDragging && "z-10 opacity-80 shadow-lg")}>
      {sortable && (
        <button type="button" aria-label={`Reorder ${task.title}`} className="grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center text-dim hover:text-muted md:absolute md:-left-4 md:w-4 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100" {...attributes} {...listeners}>
          <GripVertical className="size-3.5" aria-hidden />
        </button>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.title}
        disabled={temp}
        onClick={() => actions.toggle(task)}
        className="grid size-8 shrink-0 place-items-center"
      >
        <span className={cn("grid size-[18px] place-items-center rounded-[5px] border-[1.5px] transition-colors", task.done ? "border-accent bg-accent text-on-accent" : "border-dim group-hover:border-muted")}>
          {task.done && <Check className="size-3" strokeWidth={3.5} aria-hidden />}
        </span>
      </button>
      {editing ? (
        <input
          autoFocus
          aria-label="Task title"
          value={draft}
          maxLength={120}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setDraft(task.title);
              setEditing(false);
            }
          }}
          className="min-w-0 flex-1 rounded-md bg-transparent text-sm outline-none ring-1 ring-accent"
        />
      ) : (
        <button type="button" disabled={temp} onClick={() => setEditing(true)} className={cn("min-w-0 flex-1 break-words text-left text-sm leading-snug", task.done && "text-muted line-through")}>
          {task.title}
        </button>
      )}
      {!temp && (
        <DropMenu
          label={`Options for ${task.title}`}
          trigger={
            <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted hover:bg-surface hover:text-text md:absolute md:right-1 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100 md:data-[state=open]:opacity-100">
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
          }
          items={[
            { label: "Move to tomorrow", onSelect: () => actions.patch.mutate({ id: task.id, date: addDays(task.date, 1) }) },
            { label: "Move to another day…", onSelect: () => setMoveOpen(true) },
            { label: "Delete", danger: true, onSelect: () => actions.remove.mutate(task) },
          ]}
        />
      )}
      <Modal open={moveOpen} onOpenChange={setMoveOpen} title="Move task" description={task.title}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            actions.patch.mutate({ id: task.id, date: moveDate });
            setMoveOpen(false);
          }}
        >
          <Field label="Date" type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} required />
          <Button type="submit">Move to {shortDate(moveDate)}</Button>
        </form>
      </Modal>
    </li>
  );
}

/** A day's task list with add input. Used by Today and by each Tasks day card. */
export function TaskList({ date, tasks, previousCount, sortable = true }: { date: string; tasks: Task[]; previousCount?: number; sortable?: boolean }) {
  const actions = useTaskActions();
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: `day-${date}`, data: { date } });
  const full = tasks.length >= LIMITS.maxTasksPerDay;

  return (
    <div ref={dropRef} className={cn("flex flex-col gap-1.5 rounded-[14px]", isOver && "ring-1 ring-accent")}>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-1.5" aria-label="Tasks">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} actions={actions} sortable={sortable} />
          ))}
        </ul>
      </SortableContext>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const t = title.trim();
          if (!t || full) return;
          actions.create.mutate({ date, title: t });
          setTitle("");
          input.current?.focus();
        }}
      >
        <label className="flex min-h-11 items-center gap-2 rounded-[12px] px-2.5 text-sm text-muted focus-within:bg-surface-2 focus-within:ring-1 focus-within:ring-accent">
          <Plus className="size-4 shrink-0" aria-hidden />
          <span className="sr-only">Add task for {shortDate(date)}</span>
          <input ref={input} value={title} maxLength={120} disabled={full} onChange={(e) => setTitle(e.target.value)} placeholder={full ? "This day is full (30 tasks)" : "Add task"} className="min-w-0 flex-1 bg-transparent py-2 text-text outline-none placeholder:text-label" />
        </label>
      </form>
      {!tasks.length && !!previousCount && (
        <button type="button" onClick={() => actions.copyPrevious.mutate(date)} className="flex min-h-10 items-center gap-2 rounded-[12px] px-2.5 text-[13px] text-label hover:text-text">
          <Copy className="size-3.5" aria-hidden /> Copy yesterday&apos;s list
        </button>
      )}
    </div>
  );
}
