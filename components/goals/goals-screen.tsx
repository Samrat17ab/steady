"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Plus, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { AREAS, areaLabel } from "@/lib/config";
import { deadlineLabel, deadlineState } from "@/lib/domain/goals";
import type { Goal } from "@/lib/types";
import { Button, Card, cn, Dot, EmptyRings, ErrorState, Micro, Ring, Skeleton } from "../ui/primitives";
import { AREA_ICONS, GoalDialog, ProgressBar } from "./shared";

const LifeRadar = dynamic(() => import("../charts/radar-chart"), { ssr: false, loading: () => <Skeleton className="h-[300px]" /> });

interface GoalsResponse {
  goals: Goal[];
  areas: { key: string; progress: number | null; count: number }[];
  habits: { id: string; name: string; color: string }[];
  today: string;
}

function GoalCard({ goal, today, habits }: { goal: Goal; today: string; habits: GoalsResponse["habits"] }) {
  const dl = deadlineState(goal, today);
  const label = deadlineLabel(dl);
  const done = goal.steps.filter((s) => s.done).length;
  return (
    <Link href={`/goals/view?id=${goal.id}`} className="card flex flex-col gap-3 p-5 transition-colors hover:border-border-strong">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-base font-semibold leading-snug">{goal.title}</h3>
        <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-[11px] text-muted">{areaLabel(goal.area)}</span>
      </div>
      <div className="flex items-center gap-3">
        <ProgressBar percent={goal.progress} label={`${goal.title} progress`} />
        <span className="num w-10 text-right font-display text-sm font-bold">{goal.progress}%</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {goal.steps.length > 0 && (
          <span className="num">
            {done}/{goal.steps.length} steps
          </span>
        )}
        {label && <span className={cn("rounded-full px-2.5 py-1", dl.kind === "overdue" ? "bg-danger/10 text-danger" : "bg-surface-2")}>{label}</span>}
        {goal.habitIds.length > 0 && (
          <span className="ml-auto flex items-center gap-1" aria-label={`${goal.habitIds.length} linked habits`}>
            {goal.habitIds.map((id) => {
              const h = habits.find((x) => x.id === id);
              return h ? <Dot key={id} color={h.color} /> : null;
            })}
          </span>
        )}
      </div>
    </Link>
  );
}

export function GoalsScreen() {
  const q = useQuery({ queryKey: ["goals"], queryFn: () => api<GoalsResponse>("/goals") });
  const [filter, setFilter] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showDone, setShowDone] = useState(false);

  if (q.isError) return <ErrorState message="Couldn't load your goals." onRetry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-80" />
        <Skeleton className="h-48" />
      </div>
    );
  const d = q.data;
  const radar = AREAS.map((a) => {
    const row = d.areas.find((x) => x.key === a.key);
    return { area: a.key, label: a.label.split(" & ")[0], value: row?.progress ?? 0, empty: row?.progress === null || row?.progress === undefined };
  });
  const visible = d.goals.filter((g) => g.status !== "archived" && (!filter || g.area === filter));
  const active = visible.filter((g) => g.status === "active");
  const completed = visible.filter((g) => g.status === "completed");

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <Micro>Life balance</Micro>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> New goal
          </Button>
        </div>
        <div className="grid items-center gap-4 lg:grid-cols-[1.1fr_1fr]">
          <div role="img" aria-label={`Life balance: ${radar.map((r) => `${r.label} ${r.empty ? "no goals" : `${r.value}%`}`).join(", ")}`}>
            <LifeRadar data={radar} />
          </div>
          <ul className="flex flex-col gap-2.5">
            {AREAS.map((a) => {
              const row = d.areas.find((x) => x.key === a.key);
              const Icon = AREA_ICONS[a.key];
              return (
                <li key={a.key} className="flex items-center gap-3 text-sm">
                  <Icon className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="w-36 shrink-0 truncate text-muted">{a.label}</span>
                  {row?.progress === null || row?.progress === undefined ? (
                    <span className="text-xs text-label">No goals</span>
                  ) : (
                    <>
                      <ProgressBar percent={row.progress} label={`${a.label} progress`} />
                      <span className="num w-9 text-right text-xs">{row.progress}%</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {AREAS.map((a) => {
          const row = d.areas.find((x) => x.key === a.key);
          const Icon = AREA_ICONS[a.key];
          const on = filter === a.key;
          return (
            <button key={a.key} type="button" aria-pressed={on} onClick={() => setFilter(on ? null : a.key)} className={cn("card flex flex-col items-start gap-3 p-4 text-left transition-colors hover:border-border-strong", on && "border-accent bg-accent-soft")}>
              <div className="flex w-full items-start justify-between">
                <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-accent">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <Ring percent={row?.progress ?? 0} size={36} stroke={4} label={row?.progress == null ? "No goals" : `${row.progress}%`}>
                  <span />
                </Ring>
              </div>
              <span className="font-display text-[13px] font-semibold leading-tight">{a.label}</span>
              <span className="text-xs text-muted">
                {row?.count ?? 0} goal{row?.count === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>

      {filter && (
        <div>
          <button type="button" onClick={() => setFilter(null)} className="inline-flex h-9 items-center gap-2 rounded-full border border-accent bg-accent-soft px-3.5 text-sm" aria-label={`Clear filter: ${areaLabel(filter)}`}>
            {areaLabel(filter)} <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}

      {active.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {active.map((g) => (
            <GoalCard key={g.id} goal={g} today={d.today} habits={d.habits} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyRings>
            <p className="text-muted">{filter ? `No active goals in ${areaLabel(filter)}.` : "Set a goal and break it into small steps."}</p>
            <Button onClick={() => setCreating(true)}>+ New goal</Button>
          </EmptyRings>
        </Card>
      )}

      {completed.length > 0 && (
        <section>
          <button type="button" aria-expanded={showDone} onClick={() => setShowDone(!showDone)} className="flex min-h-11 items-center gap-2 font-display text-sm font-semibold text-muted hover:text-text">
            <ChevronDown className={cn("size-4 transition-transform", showDone && "rotate-180")} aria-hidden />
            Completed ({completed.length})
          </button>
          {showDone && (
            <div className="mt-2 grid gap-3 opacity-80 md:grid-cols-2 xl:grid-cols-3">
              {completed.map((g) => (
                <GoalCard key={g.id} goal={g} today={d.today} habits={d.habits} />
              ))}
            </div>
          )}
        </section>
      )}

      <GoalDialog open={creating} onOpenChange={setCreating} habits={d.habits} presetArea={filter} />
    </div>
  );
}
