"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Flame, Medal, NotebookPen } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatPercent } from "@/lib/domain/completion";
import { addMonths, monthLabel, shortDate, shortMonthName } from "@/lib/domain/dates";
import { RANGE_LABELS, lastTwelveMonths, type LeaderRow, type RangeKey, type SeriesPoint, type StreakRow, type Tiles } from "@/lib/domain/insights";
import { useMe } from "@/lib/hooks";
import type { Rhythm } from "@/lib/types";
import { Card, cn, ErrorState, Micro, Segmented, Skeleton, Tip } from "../ui/primitives";
import { CorrelationsCard } from "./correlations-card";
import { HeatmapCard } from "./heatmap-card";

const HeroChart = dynamic(() => import("../charts/hero-chart"), { ssr: false, loading: () => <Skeleton className="h-[260px]" /> });

interface Overview {
  today: string;
  range: RangeKey;
  series: { points: SeriesPoint[]; average: number | null };
  tiles: Tiles;
  leaderboard: LeaderRow[];
  streaks: { rows: StreakRow[]; freezesThisMonth: number };
  habits: { id: string; name: string; rhythm: Rhythm; color: string }[];
  reflections: string[];
}

function tickFor(p: SeriesPoint, range: RangeKey) {
  if (range === "year") return shortMonthName(p.label);
  return shortDate(p.date);
}

export function InsightsScreen() {
  const me = useMe();
  const [habit, setHabit] = useState("");
  const [range, setRange] = useState<RangeKey>("30d");
  const [rhythm, setRhythm] = useState<"daily" | "weekly" | "monthly">("daily");
  const [showAll, setShowAll] = useState(false);
  const q = useQuery({ queryKey: ["insights", "overview", habit, range], queryFn: () => api<Overview>(`/insights/overview?habit=${habit}&range=${range}`) });

  if (q.isError) return <ErrorState message="Couldn't load insights." onRetry={() => q.refetch()} />;
  const d = q.data;
  const selected = d?.habits.find((h) => h.id === habit);
  const board = d?.leaderboard.filter((r) => r.rhythm === rhythm) ?? [];
  const maxStreak = Math.max(1, ...(d?.streaks.rows.map((r) => r.streak) ?? [1]));
  const points = d?.series.points.map((p) => ({ label: range === "year" ? monthLabel(p.label) : range === "3m" ? `Week of ${shortDate(p.date)}` : shortDate(p.date), tick: tickFor(p, range), value: p.value })) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Micro>{selected?.name ?? "All habits"}</Micro>
            <p className="num mt-1 font-display text-5xl font-bold">{d ? formatPercent(d.series.average) : " "}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Habit" value={habit} onChange={(e) => setHabit(e.target.value)} className="h-10 max-w-48 rounded-full border border-border bg-surface-2 px-3.5 font-display text-[12px] font-semibold uppercase tracking-wider">
              <option value="">All habits</option>
              {d?.habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <select aria-label="Range" value={range} onChange={(e) => setRange(e.target.value as RangeKey)} className="h-10 rounded-full border border-border bg-surface-2 px-3.5 font-display text-[12px] font-semibold uppercase tracking-wider">
              {Object.entries(RANGE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4" role="img" aria-label={`${selected?.name ?? "All habits"}, ${RANGE_LABELS[range]}: average ${d ? formatPercent(d.series.average) : ""}. ${points.filter((p) => p.value !== null).map((p) => `${p.label} ${p.value}%`).join(", ")}`}>
          {d ? <HeroChart points={points} /> : <Skeleton className="h-[260px]" />}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="text-center">
          <Micro>This week</Micro>
          <p className="num mt-2 font-display text-3xl font-bold">{d ? formatPercent(d.tiles.thisWeek) : "…"}</p>
        </Card>
        <Card className="text-center">
          <Micro>Vs last week</Micro>
          <Tip content="Percentage points, compared with the same weekdays last week">
            <p tabIndex={0} className={cn("num mt-2 font-display text-3xl font-bold", d?.tiles.vsLastWeek != null && (d.tiles.vsLastWeek >= 0 ? "text-accent" : "text-danger"))}>
              {d?.tiles.vsLastWeek == null ? "—" : `${d.tiles.vsLastWeek >= 0 ? "+" : "−"}${Math.abs(d.tiles.vsLastWeek)}%`}
            </p>
          </Tip>
        </Card>
        <Card className="text-center">
          <Micro>Best streak</Micro>
          <Tip content={d?.tiles.bestStreak?.habitName ?? "No streaks yet"}>
            <p tabIndex={0} className="num mt-2 flex items-center justify-center gap-1.5 font-display text-3xl font-bold">
              <Flame className="size-6 text-flame" aria-hidden />
              {d?.tiles.bestStreak?.value ?? 0}
            </p>
          </Tip>
        </Card>
        <Card className="text-center">
          <Micro>Needs attention</Micro>
          <p className="mt-3 truncate font-display text-lg font-semibold">{d ? (d.tiles.needsAttention ?? "All on track") : "…"}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <Micro>Habit leaderboard</Micro>
            <Segmented className="w-36" label="Leaderboard rhythm" value={rhythm} onChange={setRhythm} options={[{ value: "daily", label: "D" }, { value: "weekly", label: "W" }, { value: "monthly", label: "M" }]} />
          </div>
          {!d ? (
            <Skeleton className="h-48" />
          ) : board.length ? (
            <ol className="flex flex-col gap-3">
              {(showAll ? board : board.slice(0, 5)).map((r, i) => (
                <li key={r.habitId} className="flex items-center gap-3">
                  <span className="grid w-6 place-items-center" role="img" aria-label={`Rank ${i + 1}`}>
                    {i < 3 ? <Medal className={cn("size-4", i === 0 ? "text-star" : i === 1 ? "text-frozen" : "text-flame")} aria-hidden /> : <span className="num text-xs text-label">{i + 1}</span>}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                      <span className="truncate">{r.name}</span>
                      <span className="num font-semibold text-accent">{formatPercent(r.percent)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${r.percent ?? 0}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">No {rhythm} habits yet.</p>
          )}
          {board.length > 5 && (
            <button type="button" onClick={() => setShowAll(!showAll)} className="mt-4 min-h-10 text-sm text-accent hover:underline">
              {showAll ? "Show top 5" : `Show all (${board.length})`}
            </button>
          )}
        </Card>

        <Card className="flex flex-col">
          <Micro className="mb-4 block">Top streaks</Micro>
          {!d ? (
            <Skeleton className="h-48" />
          ) : d.streaks.rows.length ? (
            <ol className="flex flex-col gap-3">
              {d.streaks.rows.slice(0, 6).map((r) => (
                <li key={r.habitId}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="truncate">{r.name}</span>
                    <span className="num font-semibold text-accent">{r.label}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(r.streak / maxStreak) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Check in two days in a row to start a streak.</p>
          )}
          <p className="num mt-auto pt-4 text-xs text-muted">Freezes used this month: {d?.streaks.freezesThisMonth ?? 0}</p>
        </Card>
      </div>

      <CorrelationsCard />
      <HeatmapCard isDemo={!!me.data?.user.isDemo} />

      <Card>
        <Micro className="mb-4 block">Monthly reflections</Micro>
        {d && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {lastTwelveMonths(d.today).map((m) => {
              const written = d.reflections.includes(m);
              return (
                <li key={m}>
                  <Link href={`/reflection?month=${m}`} className={cn("flex min-h-14 items-center gap-2 rounded-[13px] border px-3 py-2 text-sm hover:border-border-strong", written ? "border-accent/40 bg-accent-soft" : "border-border bg-surface-2 text-muted")}>
                    {written ? <Check className="size-4 shrink-0 text-accent" aria-hidden /> : <NotebookPen className="size-4 shrink-0" aria-hidden />}
                    <span>
                      <span className="block font-medium text-text">{monthLabel(m).replace(/ \d{4}$/, "")}</span>
                      <span className="text-xs">{written ? "Written" : m === addMonths(d.today.slice(0, 7), 0) ? "In progress" : "Not written"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
