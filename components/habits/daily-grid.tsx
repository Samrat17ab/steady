"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient } from "@tanstack/react-query";
import { Flame, GripVertical, Star } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { averageScore, dayScores, formatPercent } from "@/lib/domain/completion";
import { daysInMonth, longDate, minDate, monthEnd, monthStart } from "@/lib/domain/dates";
import { canFreeze } from "@/lib/domain/freezes";
import { habitStats } from "@/lib/domain/stats";
import { isDue } from "@/lib/domain/targets";
import type { StatusMap } from "@/lib/domain/types";
import { useOnline } from "@/lib/hooks";
import type { GridResponse, Habit } from "@/lib/types";
import { useLongPress } from "@/lib/use-long-press";
import { DropMenu } from "../ui/overlay";
import { Button, Card, cn, Dot, EmptyRings, Micro, Tip } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { CheckDotVisual, statusWord, type DotState } from "./check-dot";
import type { SetCheckin } from "./habits-screen";

const HABIT_COL = 150;
const STATS_COL = 128;

interface CellRef {
  habit: Habit;
  date: string;
  state: DotState;
  statuses: StatusMap;
}

function Sparkline({ points, today, n }: { points: { date: string; score: number | null }[]; today: string; n: number }) {
  const H = 56;
  const valid = points.map((p, i) => ({ ...p, i })).filter((p) => p.score !== null && p.date <= today) as { date: string; score: number; i: number }[];
  const x = (i: number) => i + 0.5;
  const y = (s: number) => 4 + (1 - s / 100) * (H - 8);
  const line = valid.map((p, k) => `${k ? "L" : "M"}${x(p.i)},${y(p.score)}`).join(" ");
  const area = valid.length ? `${line} L${x(valid[valid.length - 1].i)},${H} L${x(valid[0].i)},${H} Z` : "";
  return (
    <div className="relative" style={{ height: H }} aria-hidden>
      <svg viewBox={`0 0 ${n} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--c-accent)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--c-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {area && <path d={area} fill="url(#spark-fill)" />}
        {line && <path d={line} fill="none" stroke="var(--c-accent)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      </svg>
      {valid.map((p) => (
        <span key={p.date} className="absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-accent bg-surface" style={{ left: `${(x(p.i) / n) * 100}%`, top: y(p.score) }} />
      ))}
    </div>
  );
}

function GridCell({
  cell,
  col,
  row,
  focused,
  isToday,
  onActivate,
  onMenu,
  onKey,
  register,
}: {
  cell: CellRef;
  col: number;
  row: number;
  focused: boolean;
  isToday: boolean;
  onActivate: () => void;
  onMenu: (el: HTMLElement) => void;
  onKey: (e: React.KeyboardEvent, el: HTMLElement) => void;
  register: (r: number, c: number, el: HTMLButtonElement | null) => void;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const lp = useLongPress(() => ref.current && onMenu(ref.current));
  const interactive = !["future", "unscheduled", "before"].includes(cell.state);
  return (
    <div role="gridcell" className={cn("grid h-11 place-items-center", isToday && "bg-accent-soft")}>
      <button
        ref={(el) => {
          ref.current = el;
          register(row, col, el);
        }}
        type="button"
        tabIndex={focused ? 0 : -1}
        aria-disabled={!interactive}
        aria-label={`${cell.habit.name}, ${longDate(cell.date)}, ${statusWord(cell.state)}`}
        onClick={() => {
          if (lp.fired.current) return;
          if (interactive) onActivate();
        }}
        onKeyDown={(e) => ref.current && onKey(e, ref.current)}
        {...lp.props}
        className={cn("group grid size-8 place-items-center rounded-full", !interactive && "cursor-default")}
      >
        <CheckDotVisual state={cell.state} />
      </button>
    </div>
  );
}

function SortableRow({ id, cols, children }: { id: string; cols: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id });
  const handle = (
    <button type="button" aria-label="Drag to reorder" className="grid h-8 w-4 shrink-0 cursor-grab touch-none place-items-center text-dim hover:text-muted md:opacity-0 md:group-hover/row:opacity-100 md:focus:opacity-100" {...attributes} {...listeners}>
      <GripVertical className="size-3.5" aria-hidden />
    </button>
  );
  return (
    <div ref={setNodeRef} role="row" style={{ gridTemplateColumns: cols, transform: CSS.Transform.toString(transform), transition }} className={cn("group/row grid", isDragging && "relative z-20 bg-surface shadow-xl")}>
      {children(handle)}
    </div>
  );
}

export function DailyGrid({ data, setCheckin, rowActions, onNew }: { data: GridResponse; setCheckin: SetCheckin; rowActions: (h: Habit) => React.ReactNode; onNew: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const n = daysInMonth(data.month);
  const days = useMemo(() => Array.from({ length: n }, (_, i) => `${data.month}-${String(i + 1).padStart(2, "0")}`), [data.month, n]);
  const from = monthStart(data.month);
  const to = monthEnd(data.month);
  // A local order applies only to the rows it was made from, so a refetch resets it.
  const [orderState, setOrderState] = useState<{ rows: GridResponse["rows"]; ids: string[] } | null>(null);
  const order = orderState?.rows === data.rows ? orderState.ids : null;
  const setOrder = (ids: string[] | null) => setOrderState(ids ? { rows: data.rows, ids } : null);
  const rows = useMemo(() => {
    const base = data.rows.map((r) => ({ ...r, map: new Map(Object.entries(r.checkins)) as StatusMap }));
    if (!order) return base;
    return [...base].sort((a, b) => order.indexOf(a.habit.id) - order.indexOf(b.habit.id));
  }, [data.rows, order]);
  const maps = useMemo(() => new Map(rows.map((r) => [r.habit.id, r.map])), [rows]);
  const spark = useMemo(() => (from <= data.today ? dayScores(rows.map((r) => r.habit), maps, from, minDate(to, data.today)) : []), [rows, maps, from, to, data.today]);
  const avg = averageScore(spark.map((p) => p.score));
  const todayCol = days.indexOf(data.today);

  const [focus, setFocus] = useState<[number, number]>([0, todayCol >= 0 ? todayCol : 0]);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const register = (r: number, c: number, el: HTMLButtonElement | null) => {
    if (el) cells.current.set(`${r}:${c}`, el);
    else cells.current.delete(`${r}:${c}`);
  };
  const moveFocus = (r: number, c: number) => {
    const rr = Math.max(0, Math.min(rows.length - 1, r));
    const cc = Math.max(0, Math.min(n - 1, c));
    setFocus([rr, cc]);
    cells.current.get(`${rr}:${cc}`)?.focus();
  };

  const [menu, setMenu] = useState<{ cell: CellRef; rect: DOMRect; r: number; c: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth || todayCol < 0) return;
    const narrow = el.clientWidth < 700;
    const hc = narrow ? 112 : HABIT_COL;
    const sc = narrow ? 84 : STATS_COL;
    const colW = (el.scrollWidth - hc - sc) / n;
    el.scrollLeft = Math.max(0, hc + (todayCol + 1) * colW - (el.clientWidth - sc) + colW * 2);
  }, [n, todayCol]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = async (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = rows.map((r) => r.habit.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    setOrder(next);
    try {
      await api("/habits/reorder", { method: "POST", body: { ids: next } });
      qc.invalidateQueries();
    } catch {
      setOrder(null);
      toast.show({ message: "Couldn't save the new order.", tone: "error" });
    }
  };

  const cellOf = (habit: Habit, map: StatusMap, date: string): CellRef => {
    const state: DotState = date < habit.startDate ? "before" : !isDue(habit, date) ? "unscheduled" : date > data.today ? "future" : map.get(date) ?? "empty";
    return { habit, date, state, statuses: map };
  };

  const act = (cell: CellRef, action: "toggle" | "done" | "minimum" | "frozen" | "clear") => {
    if (!online) return toast.show({ message: "You're offline.", tone: "error" });
    if (["future", "unscheduled", "before"].includes(cell.state)) return;
    const s = cell.state;
    if (action === "toggle") return setCheckin(cell.habit, cell.date, s === "empty" ? "done" : null);
    if (action === "clear") return s !== "empty" && setCheckin(cell.habit, cell.date, null);
    if (action === "minimum" && !cell.habit.minimumVersion) return;
    if (action === "frozen") {
      const check = canFreeze(cell.habit, cell.statuses, cell.date, data.today, data.weekStart, { manual: true });
      if (!check.ok) return toast.show({ message: check.reason, tone: "error" });
    }
    setCheckin(cell.habit, cell.date, action);
  };

  if (!rows.length) {
    return (
      <Card className="py-6">
        <EmptyRings>
          <p className="text-muted">Add your first habit</p>
          <Button onClick={onNew}>+ New Habit</Button>
        </EmptyRings>
      </Card>
    );
  }

  // Column widths come from CSS variables so phones get narrower sticky columns.
  const cols = `var(--hc) repeat(${n}, minmax(32px, 1fr)) var(--sc)`;
  const menuCell = menu?.cell;
  const freezeCheck = menuCell ? canFreeze(menuCell.habit, menuCell.statuses, menuCell.date, data.today, data.weekStart, { manual: true }) : null;

  return (
    <div className="card overflow-hidden p-0">
      <p className="sr-only">{`Daily score this month averages ${formatPercent(avg)}. ${spark.filter((p) => p.score !== null).map((p) => `${+p.date.slice(8)}: ${p.score}%`).join(", ")}`}</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <div ref={scroller} className="scroll-x">
        <div role="grid" aria-label={`Daily habits for ${data.month}`} aria-rowcount={rows.length + 1} className="flex flex-col py-3 [--hc:112px] [--sc:84px] md:[--hc:150px] md:[--sc:128px]" style={{ minWidth: `calc(var(--hc) + var(--sc) + ${n * 32}px)` }}>
          {/* Sparkline band */}
          <div className="grid" style={{ gridTemplateColumns: cols }} aria-hidden="true">
          <div className="sticky left-0 z-10 flex items-end gap-2 bg-surface px-4 pb-2" aria-hidden>
            <span className="mb-0.5 size-1.5 rounded-full bg-accent" />
            <Micro>Daily score</Micro>
          </div>
          <div style={{ gridColumn: `span ${n}` }} className="pb-2">
            <Sparkline points={spark} today={data.today} n={n} />
          </div>
          <div className="sticky right-0 z-10 flex flex-col items-center justify-end gap-1 bg-surface pb-2" aria-hidden>
            <Micro>Avg</Micro>
            <span className="num rounded-full border border-border bg-surface-2 px-3 py-1 font-display text-sm font-bold text-accent">{formatPercent(avg)}</span>
          </div>
          </div>

          {/* Header row */}
          <div role="row" className="grid" style={{ gridTemplateColumns: cols }}>
            <div role="columnheader" className="sticky left-0 z-10 flex items-center bg-surface px-4">
              <Micro>Habit</Micro>
            </div>
            {days.map((d, i) => (
              <div role="columnheader" key={d} className={cn("num grid h-8 place-items-center font-display text-[11px]", i === todayCol ? "bg-accent-soft font-bold text-accent" : "text-label")}>
                {i + 1}
              </div>
            ))}
            <div role="columnheader" className="sticky right-0 z-10 grid place-items-center bg-surface">
              <Micro>Stats</Micro>
            </div>
          </div>

            <SortableContext items={rows.map((r) => r.habit.id)} strategy={verticalListSortingStrategy}>
              {rows.map((row, r) => {
                const stats = habitStats(row.habit, row.map, data.today, data.weekStart, from, to);
                return (
                  <SortableRow key={row.habit.id} id={row.habit.id} cols={cols}>
                    {(handle) => (
                      <>
                        <div role="rowheader" className="sticky left-0 z-10 flex items-center gap-1.5 bg-surface pl-1 pr-9 md:pr-2 transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--c-accent)_14%,var(--c-surface))] group-focus-within/row:bg-[color-mix(in_srgb,var(--c-accent)_14%,var(--c-surface))]">
                          {handle}
                          <Dot color={row.habit.color} />
                          <Tip content={`${stats.full} full · ${stats.minimum} minimum this month${row.habit.minimumVersion ? ` · Minimum: ${row.habit.minimumVersion}` : ""}`}>
                            <span tabIndex={-1} className="line-clamp-2 min-w-0 flex-1 font-display text-[11px] font-semibold uppercase leading-tight tracking-wide group-hover/row:text-accent group-focus-within/row:text-accent">
                              {row.habit.name}
                            </span>
                          </Tip>
                          <div className="absolute right-0.5 top-1/2 -translate-y-1/2">{rowActions(row.habit)}</div>
                        </div>
                        {days.map((date, c) => {
                          const cell = cellOf(row.habit, row.map, date);
                          return (
                            <GridCell
                              key={date}
                              cell={cell}
                              row={r}
                              col={c}
                              isToday={c === todayCol}
                              focused={focus[0] === r && focus[1] === c}
                              register={register}
                              onActivate={() => {
                                setFocus([r, c]);
                                act(cell, "toggle");
                              }}
                              onMenu={(el) => {
                                if (["future", "unscheduled", "before"].includes(cell.state)) return;
                                setFocus([r, c]);
                                setMenu({ cell, rect: el.getBoundingClientRect(), r, c });
                              }}
                              onKey={(e, el) => {
                                const k = e.key;
                                if (k === "ArrowRight") moveFocus(r, c + 1);
                                else if (k === "ArrowLeft") moveFocus(r, c - 1);
                                else if (k === "ArrowDown") moveFocus(r + 1, c);
                                else if (k === "ArrowUp") moveFocus(r - 1, c);
                                else if (k === "Home") moveFocus(r, 0);
                                else if (k === "End") moveFocus(r, n - 1);
                                else if (k === " " || k === "Enter") act(cell, "toggle");
                                else if (k === "m" || k === "M") act(cell, "minimum");
                                else if (k === "f" || k === "F") act(cell, "frozen");
                                else if (k === "Delete" || k === "Backspace") act(cell, "clear");
                                else if (k === "ContextMenu" || (k === "F10" && e.shiftKey)) {
                                  if (!["future", "unscheduled", "before"].includes(cell.state)) setMenu({ cell, rect: el.getBoundingClientRect(), r, c });
                                } else return;
                                e.preventDefault();
                              }}
                            />
                          );
                        })}
                        <div role="gridcell" className="num sticky right-0 z-10 flex items-center justify-center gap-2.5 bg-surface px-2 text-[12px] transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--c-accent)_14%,var(--c-surface))]">
                          <span className="w-9 text-right font-semibold max-md:w-8">{formatPercent(stats.percent)}</span>
                          <Tip content={`Current streak ${stats.currentStreak} · Best ${stats.bestStreak} · ${stats.freeze.label}`}>
                            <span tabIndex={-1} className="inline-flex items-center gap-0.5 text-muted">
                              <Flame className="size-3.5 text-flame" aria-hidden />
                              {stats.currentStreak}
                              <span className="sr-only">current streak</span>
                            </span>
                          </Tip>
                          <span className="inline-flex items-center gap-0.5 text-muted max-md:hidden">
                            <Star className="size-3.5 fill-star text-star" aria-hidden />
                            {stats.bestStreak}
                            <span className="sr-only">best streak</span>
                          </span>
                        </div>
                      </>
                    )}
                  </SortableRow>
                );
              })}
            </SortableContext>
        </div>
      </div>
      </DndContext>

      {menu && menuCell && (
        <DropMenu
          open
          onOpenChange={(o) => {
            if (!o) {
              const { r, c } = menu;
              setMenu(null);
              requestAnimationFrame(() => cells.current.get(`${r}:${c}`)?.focus());
            }
          }}
          label={`Options for ${menuCell.habit.name} on ${longDate(menuCell.date)}`}
          align="start"
          trigger={<span aria-hidden className="pointer-events-none fixed size-8" style={{ left: menu.rect.left, top: menu.rect.top }} />}
          items={[
            { label: "Done", onSelect: () => act(menuCell, "done"), disabled: menuCell.state === "done" },
            ...(menuCell.habit.minimumVersion ? [{ label: "Minimum", hint: menuCell.habit.minimumVersion, onSelect: () => act(menuCell, "minimum"), disabled: menuCell.state === "minimum" }] : []),
            { label: "Freeze", hint: freezeCheck && !freezeCheck.ok ? freezeCheck.reason : "Keeps the streak. Adds nothing.", disabled: !freezeCheck?.ok || menuCell.state === "frozen", onSelect: () => act(menuCell, "frozen") },
            { label: "Clear", disabled: menuCell.state === "empty", onSelect: () => act(menuCell, "clear") },
          ]}
        />
      )}
      <p className="sr-only">Use arrow keys to move between days. Space or Enter marks done, M logs the minimum, F freezes, Delete clears.</p>
    </div>
  );
}
