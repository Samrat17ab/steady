"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCorners, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { addDays, ddmmyyyy, eachDay, shortDate, WEEKDAY_LONG, WEEKDAY_SHORT, weekday, weekStartOf } from "@/lib/domain/dates";
import { dayProgress, weekProgress } from "@/lib/domain/tasks";
import type { Mindset, Task } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Pop } from "../ui/overlay";
import { Card, cn, ErrorState, Micro, Ring, Skeleton, Tip } from "../ui/primitives";
import { METRICS, useMindsetMutation, type MetricKey } from "./mindset-input";
import { useTaskActions } from "./task-actions";
import { TaskList } from "./task-list";

const MindsetChart = dynamic(() => import("../charts/mindset-chart"), { ssr: false, loading: () => <Skeleton className="h-[190px]" /> });

interface TasksResponse {
  weekStart: string;
  weekEnd: string;
  today: string;
  tasks: Task[];
  mindset: Mindset[];
  previousDayCount: number;
}

const fmtRange = (a: string, b: string) => `${shortDate(a).replace(/^(\d) /, "0$1 ")} – ${shortDate(b).replace(/^(\d) /, "0$1 ")} ${b.slice(0, 4)}`;

function MindsetBox({ date, metric, value, today }: { date: string; metric: (typeof METRICS)[number]; value: number | null; today: string }) {
  const m = useMindsetMutation();
  const [open, setOpen] = useState(false);
  const future = date > today;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <span className="size-1.5 rounded-full" style={{ background: metric.color }} aria-hidden />
        {metric.label}
      </span>
      {future ? (
        <span className="num grid h-8 w-10 place-items-center rounded-[10px] bg-surface-2 text-sm text-label">–</span>
      ) : (
        <Pop
          open={open}
          onOpenChange={setOpen}
          label={`${metric.label} for ${shortDate(date)}`}
          trigger={
            <button type="button" aria-label={`${metric.label} for ${shortDate(date)}: ${value ?? "not logged"}`} className="num grid h-8 w-10 place-items-center rounded-[10px] bg-surface-2 font-display text-sm font-semibold hover:ring-1 hover:ring-accent">
              {value ?? "–"}
            </button>
          }
        >
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={metric.label}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value === n}
                onClick={() => {
                  m.mutate({ date, [metric.key as MetricKey]: value === n ? null : n });
                  setOpen(false);
                }}
                className={cn("num size-10 rounded-[10px] font-display text-sm font-semibold", value === n ? "bg-accent text-on-accent" : "bg-surface text-muted hover:text-text")}
              >
                {n}
              </button>
            ))}
          </div>
        </Pop>
      )}
    </div>
  );
}

function DayCard({ date, today, tasks, mindset, previousCount }: { date: string; today: string; tasks: Task[]; mindset?: Mindset; previousCount: number }) {
  const [open, setOpen] = useState(true);
  const p = dayProgress(tasks, date);
  const isToday = date === today;
  return (
    <section
      id={`day-${date}`}
      aria-label={`${WEEKDAY_LONG[weekday(date)]} ${ddmmyyyy(date)}`}
      className={cn("card flex w-[calc(100vw-2rem)] shrink-0 snap-center flex-col gap-4 p-4 sm:w-[260px] xl:w-auto xl:min-w-0 xl:flex-1", isToday && "border-accent")}
    >
      <div className="text-center">
        <h2 className="font-display text-[15px] font-bold">{WEEKDAY_LONG[weekday(date)]}</h2>
        <p className="num text-xs text-muted">{ddmmyyyy(date)}</p>
      </div>
      <div className="grid place-items-center">
        <Ring percent={p.percent} size={88} label={`${p.done} of ${p.total} tasks done`}>
          <span className="num font-display text-lg font-bold">{p.percent}%</span>
        </Ring>
      </div>
      <Micro className="text-center">Tasks</Micro>
      <TaskList date={date} tasks={tasks} previousCount={previousCount} />
      <div className="mt-auto border-t border-border pt-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-9 w-full items-center justify-between">
          <Micro>Mindset</Micro>
          <ChevronDown className={cn("size-4 text-label transition-transform", open && "rotate-180")} aria-hidden />
        </button>
        {open && (
          <div className="mt-2 flex flex-col gap-2">
            {METRICS.map((m) => (
              <MindsetBox key={m.key} date={date} metric={m} value={mindset?.[m.key] ?? null} today={today} />
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-col gap-1 text-[13px]">
          <p className="flex justify-between">
            <span className="text-muted">Completed</span>
            <span className="num font-semibold text-accent">{p.done}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted">Not completed</span>
            <span className="num font-semibold">{p.total - p.done}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

export function TasksScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const weekParam = params.get("week");
  const q = useQuery({ queryKey: ["tasks", weekParam ?? "current"], queryFn: () => api<TasksResponse>(`/tasks${weekParam ? `?weekStart=${weekParam}` : ""}`) });
  const actions = useTaskActions();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const strip = useRef<HTMLDivElement>(null);
  const d = q.data;
  const days = useMemo(() => (d ? eachDay(d.weekStart, d.weekEnd) : []), [d]);

  useEffect(() => {
    if (!d || !strip.current) return;
    const el = strip.current.querySelector<HTMLElement>(`#day-${d.today}`);
    if (el && strip.current.scrollWidth > strip.current.clientWidth) strip.current.scrollLeft = el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2;
  }, [d]);

  if (q.isError) return <ErrorState message="Couldn't load this week." onRetry={() => q.refetch()} />;
  if (!d)
    return (
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );

  const ws = me.data?.user.weekStart ?? 0;
  const thisWeek = weekStartOf(d.today, ws);
  const rel = d.weekStart === thisWeek ? "This week" : d.weekStart === addDays(thisWeek, -7) ? "Last week" : d.weekStart === addDays(thisWeek, 7) ? "Next week" : shortDate(d.weekStart);
  const goWeek = (start: string | null) => router.replace(start && start !== thisWeek ? `/tasks?week=${start}` : "/tasks", { scroll: false });
  const week = weekProgress(d.tasks, d.weekStart);
  const counts = days.map((day) => dayProgress(d.tasks, day));
  const busiest = Math.max(1, ...counts.map((c) => c.total));

  const onDragEnd = (e: DragEndEvent) => {
    const active = d.tasks.find((t) => t.id === String(e.active.id));
    if (!active || !e.over) return;
    const overId = String(e.over.id);
    const overTask = d.tasks.find((t) => t.id === overId);
    const targetDate = overTask ? overTask.date : overId.startsWith("day-") ? overId.slice(4) : null;
    if (!targetDate) return;
    const targetIds = d.tasks.filter((t) => t.date === targetDate && t.id !== active.id).map((t) => t.id);
    if (targetDate === active.date) {
      const ids = d.tasks.filter((t) => t.date === targetDate).map((t) => t.id);
      if (!overTask || overTask.id === active.id) return;
      return actions.reorder.mutate({ date: targetDate, ids: arrayMove(ids, ids.indexOf(active.id), ids.indexOf(overTask.id)) });
    }
    if (targetIds.length >= 30) return;
    const at = overTask ? targetIds.indexOf(overTask.id) : targetIds.length;
    targetIds.splice(at < 0 ? targetIds.length : at, 0, active.id);
    actions.reorder.mutate({ date: targetDate, ids: targetIds });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col items-start gap-2">
              <Micro>Week starting</Micro>
              <span className="num rounded-full bg-accent px-3.5 py-1.5 font-display text-[13px] font-bold text-on-accent">{fmtRange(d.weekStart, d.weekEnd)}</span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous week" onClick={() => goWeek(addDays(d.weekStart, -7))} className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text">
                <ChevronLeft className="size-4.5" aria-hidden />
              </button>
              <button type="button" onClick={() => goWeek(null)} className="h-10 min-w-24 rounded-full border border-border bg-surface-2 px-3 font-display text-[13px] text-muted hover:text-text" aria-label={`${rel}. Go to this week`}>
                {rel}
              </button>
              <button type="button" aria-label="Next week" onClick={() => goWeek(addDays(d.weekStart, 7))} className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text">
                <ChevronRight className="size-4.5" aria-hidden />
              </button>
            </div>
          </div>
          <h2 className="text-center font-display text-[13px] font-semibold uppercase tracking-wider">Overall progress</h2>
          <div className="flex items-end gap-4">
            <div className="flex h-40 flex-1 items-end justify-between gap-1.5 sm:gap-3" role="img" aria-label={`Tasks per day: ${counts.map((c, i) => `${WEEKDAY_SHORT[weekday(days[i])]} ${c.done} of ${c.total}`).join(", ")}`}>
              {counts.map((c, i) => {
                const h = c.total ? Math.max(12, (c.total / busiest) * 132) : 12;
                return (
                  <Tip key={days[i]} content={`${c.done} / ${c.total} done`}>
                    <div className="flex flex-1 flex-col items-center gap-2" tabIndex={-1}>
                      <div className="relative w-full max-w-7 overflow-hidden rounded-full bg-surface-2" style={{ height: h }}>
                        <div className="absolute inset-x-0 bottom-0 rounded-full bg-accent transition-[height] duration-500" style={{ height: c.total ? `${(c.done / c.total) * 100}%` : 0 }} />
                      </div>
                      <span className={cn("font-display text-[11px]", days[i] === d.today ? "text-accent" : "text-label")}>{WEEKDAY_SHORT[weekday(days[i])]}</span>
                    </div>
                  </Tip>
                );
              })}
            </div>
            <div className="flex flex-col items-center gap-2 max-sm:hidden">
              <Ring percent={week.percent} size={140} label={`${week.done} of ${week.total} tasks completed this week`} />
              <span className="num text-xs text-muted">
                {week.done} / {week.total} completed
              </span>
            </div>
          </div>
          <p className="num text-center text-xs text-muted sm:hidden">
            {week.percent}% · {week.done} / {week.total} completed
          </p>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-center font-display text-[13px] font-semibold uppercase tracking-wider">Mindset tracker</h2>
          <div className="flex justify-center gap-4 text-xs text-muted">
            {METRICS.map((m) => (
              <span key={m.key} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
                {m.label}
              </span>
            ))}
          </div>
          <div aria-label={`Mindset this week: ${d.mindset.length ? d.mindset.map((m) => `${shortDate(m.date)} energy ${m.energy ?? "–"}, focus ${m.focus ?? "–"}, motivation ${m.motivation ?? "–"}`).join("; ") : "nothing logged"}`} role="img">
            <MindsetChart days={days} logs={d.mindset} />
          </div>
          {!d.mindset.length && <p className="text-center text-sm text-muted">Log your mindset in the day cards below.</p>}
        </Card>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
        <div ref={strip} className="scroll-x -mx-4 flex snap-x snap-mandatory gap-3 px-4 pb-2 xl:mx-0 xl:snap-none xl:overflow-visible xl:px-0">
          {days.map((day, i) => (
            <DayCard key={day} date={day} today={d.today} tasks={d.tasks.filter((t) => t.date === day)} mindset={d.mindset.find((m) => m.date === day)} previousCount={i === 0 ? d.previousDayCount : counts[i - 1].total} />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
