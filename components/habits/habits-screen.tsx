"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { addMonths, monthLabel, monthOf } from "@/lib/domain/dates";
import { useCheckinMutation } from "@/lib/hooks";
import type { CheckinStatus, GridResponse, Habit, HabitListItem, Rhythm } from "@/lib/types";
import { Button, Card, ErrorState, Micro, Segmented, Skeleton } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { DailyGrid } from "./daily-grid";
import { HabitDialog } from "./habit-dialog";
import { HabitRowActions } from "./row-actions";
import { MonthlyView, WeeklyView } from "./period-views";

export type SetCheckin = (habit: Habit, date: string, status: CheckinStatus | null, opts?: { undo?: boolean }) => void;

export function HabitsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const view = (["daily", "weekly", "monthly"].includes(params.get("view") ?? "") ? params.get("view") : "daily") as Rhythm;
  const monthParam = params.get("month");
  const key = ["grid", view, monthParam ?? "current"];
  const q = useQuery({ queryKey: key, queryFn: () => api<GridResponse>(`/habits/grid?view=${view}${monthParam ? `&month=${monthParam}` : ""}`) });
  const habitsList = useQuery({ queryKey: ["habits"], queryFn: () => api<{ habits: HabitListItem[] }>("/habits") });
  const [dialog, setDialog] = useState<{ open: boolean; habit?: HabitListItem | null; preset?: Rhythm }>({ open: false });

  const go = (next: { view?: Rhythm; month?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.view) sp.set("view", next.view);
    if (next.month !== undefined) {
      if (next.month && q.data && next.month !== monthOf(q.data.today)) sp.set("month", next.month);
      else sp.delete("month");
    }
    router.replace(`/habits?${sp.toString()}`, { scroll: false });
  };

  const checkin = useCheckinMutation({
    onOptimistic: ({ habitId, date, status }) => {
      const prev = qc.getQueryData<GridResponse>(key);
      if (prev) {
        qc.setQueryData<GridResponse>(key, {
          ...prev,
          rows: prev.rows.map((r) => {
            if (r.habit.id !== habitId) return r;
            const checkins = { ...r.checkins };
            if (status) checkins[date] = status;
            else delete checkins[date];
            return { ...r, checkins };
          }),
        });
      }
      return () => prev && qc.setQueryData(key, prev);
    },
    onError: (m) => toast.show({ message: m, tone: "error" }),
  });

  const setCheckin: SetCheckin = (habit, date, status, opts) => {
    const row = q.data?.rows.find((r) => r.habit.id === habit.id);
    const previous = row?.checkins[date] ?? null;
    checkin.mutate(
      { habitId: habit.id, date, status, previous },
      {
        onSuccess: () => {
          if (opts?.undo === false) return;
          if (status === null || status === "frozen")
            toast.show({
              message: status === null ? "Check-in cleared." : "Day frozen. Your streak is safe.",
              action: { label: "Undo", onClick: () => checkin.mutate({ habitId: habit.id, date, status: previous, previous: status }) },
            });
        },
      },
    );
  };

  const fullHabit = (id: string) => habitsList.data?.habits.find((h) => h.id === id) ?? null;
  const editHabit = (h: Habit) => setDialog({ open: true, habit: fullHabit(h.id) ?? ({ ...h, goalIds: [], hasHistory: true } as unknown as HabitListItem) });

  const d = q.data;
  const isCurrent = d ? d.month === monthOf(d.today) : true;
  const month = d?.month ?? monthParam ?? "";
  const rowActions = (habit: Habit) => <HabitRowActions habit={habit} onEdit={() => editHabit(habit)} />;

  return (
    <div className="flex flex-col gap-4">
      <Card className="relative overflow-hidden py-4 md:py-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Micro>{month ? monthLabel(month) : " "}</Micro>
            <p className="mt-1 font-display text-[15px] font-semibold">
              {!d ? " " : isCurrent && d.header ? `${d.header.done}/${d.header.total} habits done today` : "Monthly summary"}
            </p>
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Previous month" disabled={!d} onClick={() => d && go({ month: addMonths(d.month, -1) })}>
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Next month" disabled={!d || isCurrent} onClick={() => d && go({ month: addMonths(d.month, 1) })}>
              <ChevronRight className="size-5" aria-hidden />
            </Button>
          </div>
        </div>
        {isCurrent && d?.header && (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-surface-2" aria-hidden>
            <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${d.header.percent}%` }} />
          </div>
        )}
      </Card>

      <div className="flex items-center gap-3">
        <Segmented
          className="flex-1"
          label="Habit rhythm"
          value={view}
          onChange={(v) => go({ view: v })}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
            { value: "monthly", label: "Monthly" },
          ]}
        />
        <Button onClick={() => setDialog({ open: true, habit: null, preset: view })} className="shrink-0">
          <Plus className="size-4" aria-hidden />
          <span className="max-sm:sr-only">New Habit</span>
        </Button>
      </div>

      {q.isError ? (
        <ErrorState message="Couldn't load your habits." onRetry={() => q.refetch()} />
      ) : !d ? (
        <Skeleton className="h-[420px]" />
      ) : view === "daily" ? (
        <DailyGrid data={d} setCheckin={setCheckin} rowActions={rowActions} onNew={() => setDialog({ open: true, habit: null, preset: "daily" })} />
      ) : view === "weekly" ? (
        <WeeklyView data={d} setCheckin={setCheckin} rowActions={rowActions} onNew={() => setDialog({ open: true, habit: null, preset: "weekly" })} />
      ) : (
        <MonthlyView data={d} setCheckin={setCheckin} rowActions={rowActions} onNew={() => setDialog({ open: true, habit: null, preset: "monthly" })} />
      )}

      {d && (
        <HabitDialog open={dialog.open} onOpenChange={(o) => setDialog((s) => ({ ...s, open: o }))} habit={dialog.habit} presetRhythm={dialog.preset} today={d.today} weekStart={d.weekStart} />
      )}
    </div>
  );
}
