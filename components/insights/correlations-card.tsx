"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { CorrelationResult, Finding } from "@/lib/domain/correlations";
import { Pop } from "../ui/overlay";
import { Card, cn, Micro, Segmented, Skeleton } from "../ui/primitives";

const METRIC_LABEL = { energy: "Energy", focus: "Focus", motivation: "Motivation" } as const;

function FindingRow({ f, mode }: { f: Finding; mode: "same" | "next" }) {
  const positive = f.delta > 0;
  const max = Math.max(f.didMean, f.skippedMean, 1);
  return (
    <li>
      <Pop
        label={`${f.habitName} and ${METRIC_LABEL[f.metric]}`}
        trigger={
          <button type="button" className="w-full rounded-[14px] px-3 py-3 text-left text-[15px] leading-relaxed hover:bg-surface-2">
            On days you do <strong className="font-semibold">{f.habitName}</strong>, your {mode === "next" ? "next-day " : ""}
            <strong className="font-semibold">{METRIC_LABEL[f.metric]}</strong> averages <strong className="num font-semibold">{f.didMean}</strong> vs <span className="num">{f.skippedMean}</span>{" "}
            <span className={cn("num font-semibold", positive ? "text-accent" : "text-danger")}>
              ({positive ? "+" : "−"}
              {Math.abs(f.delta)})
            </span>
            <span className="num text-sm text-muted">
              {" "}
              · {f.strength} · {f.didDays} vs {f.skippedDays} days
            </span>
          </button>
        }
      >
        <div className="flex w-64 flex-col gap-3">
          {[
            { label: `Did ${f.habitName}`, value: f.didMean, days: f.didDays, color: positive ? "var(--c-accent)" : "var(--c-danger)" },
            { label: "Skipped", value: f.skippedMean, days: f.skippedDays, color: "var(--c-dim)" },
          ].map((b) => (
            <div key={b.label}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">{b.label}</span>
                <span className="num">
                  {b.value} · {b.days} days
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface">
                <div className="h-full rounded-full" style={{ width: `${(b.value / Math.max(10, max)) * 100}%`, background: b.color }} />
              </div>
            </div>
          ))}
        </div>
      </Pop>
    </li>
  );
}

/** 8A: What moves your mindset. */
export function CorrelationsCard() {
  const [mode, setMode] = useState<"same" | "next">("same");
  const q = useQuery({ queryKey: ["insights", "correlations", mode], queryFn: () => api<CorrelationResult & { mode: string }>(`/insights/correlations?mode=${mode}`) });
  const d = q.data;
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Micro>What moves your mindset</Micro>
        {d?.unlocked && <Segmented className="w-56" label="Compare" value={mode} onChange={setMode} options={[{ value: "same", label: "Same day" }, { value: "next", label: "Next day" }]} />}
      </div>
      {!d ? (
        <Skeleton className="h-40" />
      ) : !d.unlocked ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[15px]">Log your mindset on 14 days to unlock this.</p>
          <div className="flex w-full max-w-sm items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={d.loggedDays} aria-valuemax={14} aria-label="Days logged">
              <div className="h-full bg-accent" style={{ width: `${Math.min(100, (d.loggedDays / 14) * 100)}%` }} />
            </div>
            <span className="num text-sm text-muted">{Math.min(d.loggedDays, 14)}/14</span>
          </div>
          <Link href="/today#mindset" className="inline-flex h-10 items-center rounded-full border border-border bg-surface-2 px-4 font-display text-sm font-semibold hover:border-border-strong">
            Log today&apos;s mindset
          </Link>
        </div>
      ) : !d.positive.length && !d.negative.length ? (
        <p className="text-muted">No clear patterns yet. Keep logging and they&apos;ll show up here.</p>
      ) : (
        <ul className="-mx-3 flex flex-col">
          {d.positive.map((f) => (
            <FindingRow key={`${f.habitId}-${f.metric}`} f={f} mode={mode} />
          ))}
          {d.negative.map((f) => (
            <FindingRow key={`${f.habitId}-${f.metric}`} f={f} mode={mode} />
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Patterns in your own data, not proof of cause.</p>
    </Card>
  );
}
