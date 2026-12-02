"use client";

import { Check, Flame, Star } from "lucide-react";
import { useMemo } from "react";
import { formatPercent } from "@/lib/domain/completion";
import { addDays, eachDay, longDate, maxDate, minDate, monthEnd, monthOf, monthStart, shortMonthName, WEEKDAY_SHORT, weekday, weekStartOf } from "@/lib/domain/dates";
import { habitStats } from "@/lib/domain/stats";
import { periodCount } from "@/lib/domain/targets";
import type { StatusMap } from "@/lib/domain/types";
import { useOnline } from "@/lib/hooks";
import type { GridResponse, Habit } from "@/lib/types";
import { Pop } from "../ui/overlay";
import { Button, Card, cn, Dot, EmptyRings, Micro } from "../ui/primitives";
import { CheckDotVisual } from "./check-dot";
import type { SetCheckin } from "./habits-screen";

type ViewProps = { data: GridResponse; setCheckin: SetCheckin; rowActions: (h: Habit) => React.ReactNode; onNew: () => void };

function MiniRing({ count, target }: { count: number; target: number }) {
  const met = count >= target;
  if (met)
    return (
      <span className="grid size-9 place-items-center rounded-full bg-accent text-on-accent shadow-[0_0_10px_var(--c-accent-glow)]">
        <Check className="size-4" strokeWidth={3} aria-hidden />
      </span>
    );
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid size-9 place-items-center">
      <svg width="36" height="36" className="absolute -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--c-surface-2)" strokeWidth="3" />
        {count > 0 && <circle cx="18" cy="18" r={r} fill="none" stroke="var(--c-accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (count / target) * c} />}
      </svg>
      <span className="num font-display text-[10px] font-semibold">
        {count}/{target}
      </span>
    </span>
  );
}

function DayToggles({ habit, days, map, today, setCheckin }: { habit: Habit; days: string[]; map: StatusMap; today: string; setCheckin: SetCheckin }) {
  const online = useOnline();
  return (
    <div className="flex flex-wrap gap-1.5" style={{ maxWidth: days.length > 7 ? 7 * 44 : undefined }}>
      {days.map((d) => {
        const disabled = d > today || d < habit.startDate || !online;
        const s = map.get(d);
        return (
          <button
            key={d}
            type="button"
            disabled={disabled}
            aria-pressed={!!s}
            aria-label={`${longDate(d)}, ${s ? (s === "minimum" ? "minimum" : "done") : "not done"}`}
            onClick={() => setCheckin(habit, d, s ? null : "done")}
            className="group flex w-10 flex-col items-center gap-1 rounded-xl py-1 disabled:opacity-40"
          >
            <span className="micro text-[9px]">{days.length > 7 ? +d.slice(8) : WEEKDAY_SHORT[weekday(d)].slice(0, 2)}</span>
            <CheckDotVisual state={d > today ? "future" : s ?? "empty"} />
          </button>
        );
      })}
    </div>
  );
}

function StatsCell({ percent, current, best }: { percent: number | null; current: string; best: string }) {
  return (
    <div className="num flex items-center justify-end gap-3 text-[12px]">
      <span className="w-9 text-right font-semibold">{formatPercent(percent)}</span>
      <span className="inline-flex items-center gap-0.5 text-muted">
        <Flame className="size-3.5 text-flame" aria-hidden />
        {current}
        <span className="sr-only">current streak</span>
      </span>
      <span className="inline-flex items-center gap-0.5 text-muted">
        <Star className="size-3.5 fill-star text-star" aria-hidden />
        {best}
        <span className="sr-only">best streak</span>
      </span>
    </div>
  );
}

export function WeeklyView({ data, setCheckin, rowActions, onNew }: ViewProps) {
  const from = monthStart(data.month);
  const to = monthEnd(data.month);
  const weeks = useMemo(() => {
    const out: { start: string; end: string; label: string }[] = [];
    for (let ws = weekStartOf(from, data.weekStart), i = 1; ws <= to; ws = addDays(ws, 7), i++) {
      const a = maxDate(ws, from);
      const b = minDate(addDays(ws, 6), to);
      out.push({ start: ws, end: addDays(ws, 6), label: `W${i} · ${+a.slice(8)}–${+b.slice(8)} ${shortMonthName(monthOf(b))}` });
    }
    return out;
  }, [from, to, data.weekStart]);

  if (!data.rows.length)
    return (
      <Card className="py-6">
        <EmptyRings>
          <p className="text-muted">No weekly habits yet</p>
          <Button onClick={onNew}>+ New weekly habit</Button>
        </EmptyRings>
      </Card>
    );

  const cols = `minmax(150px, 1.4fr) repeat(${weeks.length}, minmax(76px, 1fr)) 132px`;
  return (
    <div className="card overflow-hidden p-0">
      <div className="scroll-x">
        <div role="table" aria-label={`Weekly habits for ${data.month}`} className="py-3" style={{ minWidth: 150 + weeks.length * 76 + 132 }}>
          <div role="row" className="grid items-end" style={{ gridTemplateColumns: cols }}>
            <div role="columnheader" className="px-4 pb-2">
              <Micro>Habit</Micro>
            </div>
            {weeks.map((w) => {
              const current = w.start <= data.today && data.today <= w.end;
              return (
                <div role="columnheader" key={w.start} className={cn("pb-2 text-center font-display text-[11px]", current ? "font-bold text-accent" : "text-label")}>
                  {w.label}
                </div>
              );
            })}
            <div role="columnheader" className="px-4 pb-2 text-right">
              <Micro>Stats</Micro>
            </div>
          </div>
          {data.rows.map((row) => {
            const map = new Map(Object.entries(row.checkins)) as StatusMap;
            const stats = habitStats(row.habit, map, data.today, data.weekStart, from, to);
            return (
              <div role="row" key={row.habit.id} className="group/row grid min-h-14 items-center hover:bg-accent-soft" style={{ gridTemplateColumns: cols }}>
                <div role="rowheader" className="flex items-center gap-2 pl-4 pr-2">
                  <Dot color={row.habit.color} />
                  <span className="min-w-0 flex-1 font-display text-[12px] font-semibold uppercase tracking-wide group-hover/row:text-accent">{row.habit.name}</span>
                  {rowActions(row.habit)}
                </div>
                {weeks.map((w) => {
                  const count = periodCount(map, { start: w.start, end: w.end });
                  const current = w.start <= data.today && data.today <= w.end;
                  const future = w.start > data.today;
                  return (
                    <div role="cell" key={w.start} className={cn("grid h-14 place-items-center", current && "bg-accent-soft")}>
                      {future || w.end < row.habit.startDate ? (
                        <span role="img" className="size-9 rounded-full border-[1.5px] border-dim opacity-40" aria-label="Upcoming week" />
                      ) : (
                        <Pop
                          label={`${row.habit.name}, ${w.label}`}
                          trigger={
                            <button type="button" className="rounded-full" aria-label={`${count}/${row.habit.targetCount} ${row.habit.name}, ${w.label}. Open days.`}>
                              <MiniRing count={count} target={row.habit.targetCount} />
                            </button>
                          }
                        >
                          <p className="mb-2 font-display text-sm font-semibold">{w.label}</p>
                          <DayToggles habit={row.habit} days={eachDay(w.start, w.end)} map={map} today={data.today} setCheckin={setCheckin} />
                        </Pop>
                      )}
                    </div>
                  );
                })}
                <div role="cell" className="px-4">
                  <StatsCell percent={stats.percent} current={stats.currentLabel} best={stats.bestLabel} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function MonthlyView({ data, setCheckin, rowActions, onNew }: ViewProps) {
  const online = useOnline();
  const from = monthStart(data.month);
  const to = monthEnd(data.month);
  const isCurrent = data.month === monthOf(data.today);

  if (!data.rows.length)
    return (
      <Card className="py-6">
        <EmptyRings>
          <p className="text-muted">No monthly habits yet</p>
          <Button onClick={onNew}>+ New monthly habit</Button>
        </EmptyRings>
      </Card>
    );

  return (
    <ul className="flex flex-col gap-2" aria-label={`Monthly habits for ${data.month}`}>
      {data.rows.map((row) => {
        const map = new Map(Object.entries(row.checkins)) as StatusMap;
        const count = periodCount(map, { start: from, end: to });
        const met = count >= row.habit.targetCount;
        const status = met ? "Done" : row.habit.targetCount > 1 ? `${count}/${row.habit.targetCount}` : "Pending";
        const box = (
          <span className={cn("grid size-10 place-items-center rounded-[12px] border-[1.5px] transition-colors", met ? "border-accent bg-accent text-on-accent shadow-[0_0_10px_var(--c-accent-glow)]" : "border-dim")}>
            {met && <Check className="size-5" strokeWidth={3} aria-hidden />}
          </span>
        );
        const todayStatus = map.get(data.today);
        return (
          <li key={row.habit.id} className="card group/row flex min-h-16 items-center gap-4 px-4 py-3 hover:border-border-strong">
            {isCurrent ? (
              <button
                type="button"
                disabled={!online || data.today < row.habit.startDate}
                aria-pressed={!!todayStatus}
                aria-label={`${row.habit.name}: ${status}. ${todayStatus ? "Remove today's check-in" : "Check in today"}`}
                onClick={() => setCheckin(row.habit, data.today, todayStatus ? null : "done")}
                className="rounded-[12px]"
              >
                {box}
              </button>
            ) : (
              <Pop
                label={`Check-ins for ${row.habit.name}`}
                trigger={
                  <button type="button" className="rounded-[12px]" aria-label={`${row.habit.name}: ${status}. Choose days`}>
                    {box}
                  </button>
                }
              >
                <p className="mb-2 font-display text-sm font-semibold">Pick the days you did it</p>
                <DayToggles habit={row.habit} days={eachDay(from, to)} map={map} today={data.today} setCheckin={setCheckin} />
              </Pop>
            )}
            <Dot color={row.habit.color} />
            <span className="min-w-0 flex-1 font-display text-[15px] font-semibold">{row.habit.name}</span>
            <span className="num text-sm text-muted">{status}</span>
            {rowActions(row.habit)}
          </li>
        );
      })}
    </ul>
  );
}
