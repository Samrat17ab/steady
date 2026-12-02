"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Flame, MoreHorizontal, NotebookPen, Plus, Snowflake } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HabitDialog } from "@/components/habits/habit-dialog";
import { CheckButton } from "@/components/habits/check-dot";
import { useTaskActions } from "@/components/tasks/task-actions";
import { TaskList } from "@/components/tasks/task-list";
import { MindsetPills } from "@/components/tasks/mindset-input";
import { DropMenu } from "@/components/ui/overlay";
import { Button, Card, cn, Dot, EmptyRings, ErrorState, Micro, Ring, Skeleton, Tip } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { monthName, WEEKDAY_LONG, weekday, longDate } from "@/lib/domain/dates";
import { useCheckinMutation, useOnline } from "@/lib/hooks";
import type { CheckinStatus, TodayResponse } from "@/lib/types";
import { useLongPress } from "@/lib/use-long-press";

function greeting(name: string | null) {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}.` : `${part}.`;
}

type Item = TodayResponse["items"][number];

function TodayRow({ item, onSet, onEdit, offline }: { item: Item; onSet: (status: CheckinStatus | null) => void; onEdit: () => void; offline: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const lp = useLongPress(() => setMenuOpen(true));
  const { habit, status, stats } = item;
  const checked = status === "done" || status === "minimum";
  const badge = habit.rhythm !== "daily" ? `${stats.periodCount ?? 0}/${habit.targetCount} this ${habit.rhythm === "weekly" ? "week" : "month"}` : null;
  const freezeOk = stats.canFreezeToday.ok;

  return (
    <motion.li layout transition={{ duration: 0.2 }} className="flex min-h-16 items-center gap-3 rounded-[14px] px-3 py-2 transition-colors hover:bg-surface-2" {...lp.props}>
      <Dot color={habit.color} />
      <div className="min-w-0 flex-1">
        <p className={cn("break-words font-medium leading-snug", checked && "text-muted line-through decoration-dim")}>{habit.name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          {badge && <span className="rounded-full bg-surface-2 px-2 py-0.5">{badge}</span>}
          <Tip content={habit.rhythm === "daily" ? stats.freeze.label : `Current streak ${stats.currentLabel}`}>
            <span className="num inline-flex items-center gap-1" tabIndex={0}>
              <Flame className="size-3.5 text-flame" aria-hidden />
              {stats.currentLabel}
              <span className="sr-only">current streak</span>
            </span>
          </Tip>
          {status === "frozen" && (
            <span className="inline-flex items-center gap-1 text-frozen">
              <Snowflake className="size-3" aria-hidden /> Planned rest
            </span>
          )}
        </div>
      </div>
      {habit.minimumVersion && !checked && (
        <Tip content={habit.minimumVersion}>
          <button type="button" disabled={offline} onClick={() => onSet("minimum")} className="h-9 rounded-full border border-border px-3 font-display text-xs font-semibold text-muted hover:border-accent hover:text-accent disabled:opacity-50" aria-label={`Min: log the minimum version, ${habit.minimumVersion}`}>
            Min
          </button>
        </Tip>
      )}
      <CheckButton
        status={status}
        disabled={offline}
        label={`${habit.name}: ${checked ? "checked, tap to clear" : "mark done"}`}
        onClick={() => {
          if (lp.fired.current) return;
          onSet(checked || status === "frozen" ? null : "done");
        }}
      />
      <DropMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        label={`Options for ${habit.name}`}
        trigger={
          <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-text">
            <MoreHorizontal className="size-4.5" aria-hidden />
          </button>
        }
        items={[
          ...(habit.minimumVersion ? [{ label: "Mark minimum", hint: habit.minimumVersion, onSelect: () => onSet("minimum"), disabled: offline }] : []),
          ...(habit.rhythm === "daily"
            ? [{ label: "Freeze today", hint: freezeOk ? "Planned rest. Keeps your streak." : (stats.canFreezeToday as { reason: string }).reason, disabled: !freezeOk || offline || !!status, onSelect: () => onSet("frozen") }]
            : []),
          { label: "Clear", disabled: !status || offline, onSelect: () => onSet(null) },
          { label: "Edit habit", onSelect: onEdit },
        ]}
      />
    </motion.li>
  );
}

export function TodayScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const q = useQuery({ queryKey: ["today"], queryFn: () => api<TodayResponse>("/today") });
  const [editing, setEditing] = useState<Item["habit"] | null>(null);
  const [creating, setCreating] = useState(false);
  const taskActions = useTaskActions();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const checkin = useCheckinMutation({
    onOptimistic: ({ habitId, status }) => {
      const prev = qc.getQueryData<TodayResponse>(["today"]);
      if (prev) {
        const items = prev.items.map((i) => (i.habit.id === habitId ? { ...i, status, checked: status === "done" || status === "minimum" } : i));
        const ordered = [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
        const done = ordered.filter((i) => i.checked).length;
        qc.setQueryData<TodayResponse>(["today"], { ...prev, items: ordered, progress: { done, total: ordered.length, percent: ordered.length ? Math.round((done / ordered.length) * 100) : 0 } });
      }
      return () => prev && qc.setQueryData(["today"], prev);
    },
    onError: (m) => toast.show({ message: m, tone: "error" }),
  });

  if (q.isError) return <ErrorState message="Couldn't load today." onRetry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="mx-auto flex max-w-[720px] flex-col gap-4">
        <Skeleton className="h-44" />
        <Skeleton className="h-72" />
      </div>
    );

  const d = q.data;
  const set = (item: Item, status: CheckinStatus | null) => {
    const previous = item.status;
    checkin.mutate(
      { habitId: item.habit.id, date: d.today, status, previous },
      {
        onSuccess: () =>
          toast.show({
            message: status === null ? `Cleared ${item.habit.name}.` : status === "frozen" ? `${item.habit.name} frozen for today.` : status === "minimum" ? `Minimum logged for ${item.habit.name}.` : `${item.habit.name} done.`,
            action: { label: "Undo", onClick: () => checkin.mutate({ habitId: item.habit.id, date: d.today, status: previous, previous: status }) },
          }),
      },
    );
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = d.tasks.map((t) => t.id);
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from < 0 || to < 0) return;
    taskActions.reorder.mutate({ date: d.today, ids: arrayMove(ids, from, to) });
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4">
      <Card className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Micro>{WEEKDAY_LONG[weekday(d.today)]}</Micro>
          <p className="mt-1 font-display text-3xl font-bold md:text-4xl">{longDate(d.today)}</p>
          <p className="mt-2 text-muted">{greeting(d.user.displayName)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          <Ring percent={d.progress.percent} size={120} label={`${d.progress.done} of ${d.progress.total} habits done today`} />
          <span className="num text-sm text-muted">
            {d.progress.done} / {d.progress.total} done
          </span>
        </div>
      </Card>

      <AnimatePresence>
        {d.atRisk.length > 0 && (
          <motion.section initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card flex flex-col gap-3 border-flame/30 p-5 sm:flex-row sm:items-center" aria-label="Streak at risk">
            <Flame className="size-6 shrink-0 text-flame" aria-hidden />
            <p className="flex-1 text-[15px]">
              Your {d.atRisk[0].streak}-day streak on <strong className="font-semibold">{d.atRisk[0].name}</strong> ends at midnight.
              {d.atRisk.length > 1 && <span className="text-muted"> ({d.atRisk.length - 1} more at risk)</span>}
            </p>
            <div className="flex gap-2">
              <Button size="sm" disabled={!online} onClick={() => { const item = d.items.find((i) => i.habit.id === d.atRisk[0].habitId); if (item) set(item, "done"); }}>
                Mark done
              </Button>
              {d.atRisk[0].canFreeze && (
                <Button size="sm" variant="subtle" disabled={!online} onClick={() => { const item = d.items.find((i) => i.habit.id === d.atRisk[0].habitId); if (item) set(item, "frozen"); }}>
                  <Snowflake className="size-3.5" aria-hidden /> Use a freeze
                </Button>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {d.reflectionPrompt && (
        <Link href={`/reflection?month=${d.reflectionPrompt}`} className="card flex items-center gap-4 p-5 hover:border-border-strong">
          <span className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden>
            <NotebookPen className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block font-display font-semibold">Reflect on {monthName(d.reflectionPrompt)}</span>
            <span className="text-sm text-muted">Four short questions about last month.</span>
          </span>
        </Link>
      )}

      <Card className="px-2 py-3 md:px-3">
        <div className="flex items-center justify-between px-3 pb-2 pt-1">
          <Micro>Habits</Micro>
          <Button size="sm" variant="ghost" onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> New habit
          </Button>
        </div>
        {d.items.length ? (
          <ul className="flex flex-col">
            {d.items.map((item) => (
              <TodayRow key={item.habit.id} item={item} offline={!online} onSet={(s) => set(item, s)} onEdit={() => setEditing(item.habit)} />
            ))}
          </ul>
        ) : (
          <EmptyRings>
            <p className="text-muted">{d.hasHabits ? "Nothing is due today. Enjoy the rest." : "Add your first habit to start your day here."}</p>
            {!d.hasHabits && <Button onClick={() => setCreating(true)}>+ New Habit</Button>}
          </EmptyRings>
        )}
      </Card>

      <Card>
        <Micro className="mb-3 block">Today&apos;s tasks</Micro>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <TaskList date={d.today} tasks={d.tasks} />
        </DndContext>
      </Card>

      <Card id="mindset">
        <Micro className="mb-4 block">Mindset</Micro>
        <MindsetPills value={d.mindset} date={d.today} />
      </Card>

      <HabitDialog open={!!editing || creating} onOpenChange={(o) => { if (!o) { setEditing(null); setCreating(false); } }} habit={editing} today={d.today} weekStart={d.user.weekStart} />
    </div>
  );
}
