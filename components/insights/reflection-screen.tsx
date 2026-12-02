"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatPercent } from "@/lib/domain/completion";
import { addMonths, monthLabel } from "@/lib/domain/dates";
import type { MonthStats } from "@/lib/domain/insights";
import { Button, Card, ErrorState, Micro, Skeleton, Textarea } from "../ui/primitives";

interface ReflectionResponse {
  month: string;
  stats: MonthStats;
  reflection: { wentWell: string; slipped: string; change: string; notes: string; updatedAt: number } | null;
}

const FIELDS = [
  ["wentWell", "What went well?"],
  ["slipped", "What slipped, and why?"],
  ["change", "One change for next month"],
  ["notes", "Notes"],
] as const;
type Draft = Record<(typeof FIELDS)[number][0], string>;

function Editor({ month, initial }: { month: string; initial: Draft }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(draft);

  const save = async () => {
    setState("saving");
    try {
      await api(`/reflections/${month}`, { method: "PUT", body: latest.current });
      setState("saved");
    } catch {
      setState("error");
    }
  };
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      void api(`/reflections/${month}`, { method: "PUT", body: latest.current }).catch(() => {});
    }
  }, [month]);

  const change = (k: keyof Draft, v: string) => {
    const next = { ...draft, [k]: v };
    setDraft(next);
    latest.current = next;
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void save();
    }, 1000);
  };

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <Micro>Reflection</Micro>
        <span aria-live="polite" className="flex items-center gap-1.5 text-xs text-muted">
          {state === "saving" && "Saving…"}
          {state === "saved" && (
            <>
              <Check className="size-3.5 text-accent" aria-hidden /> Saved
            </>
          )}
          {state === "error" && (
            <button type="button" onClick={save} className="text-danger underline">
              Couldn&apos;t save. Retry
            </button>
          )}
        </span>
      </div>
      {FIELDS.map(([k, label]) => (
        <Textarea key={k} label={label} maxLength={2000} value={draft[k]} onChange={(e) => change(k, e.target.value)} />
      ))}
    </Card>
  );
}

export function ReflectionScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const month = params.get("month") ?? "";
  const q = useQuery({ queryKey: ["reflection", month], queryFn: () => api<ReflectionResponse>(`/reflections/${month}`), enabled: /^\d{4}-\d{2}$/.test(month), retry: false });

  if (!/^\d{4}-\d{2}$/.test(month) || q.isError) return <ErrorState message="Only the current and past months can be reflected on." />;
  if (!q.data) return <Skeleton className="h-[600px]" />;
  const { stats, reflection } = q.data;
  const current = new Date().toISOString().slice(0, 7);
  const tiles: [string, string][] = [
    ["Avg day score", formatPercent(stats.averageDayScore)],
    ["Best habit", stats.bestHabit ? `${stats.bestHabit.name} · ${stats.bestHabit.percent}%` : "—"],
    ["Needs attention", stats.needsAttention ? `${stats.needsAttention.name} · ${stats.needsAttention.percent}%` : "—"],
    ["Longest streak", `${stats.longestStreak}d`],
    ["Freezes used", String(stats.freezesUsed)],
    ["Tasks", `${stats.tasks.done} / ${stats.tasks.total}`],
    ["Avg energy", stats.mindset.energy?.toString() ?? "—"],
    ["Avg focus", stats.mindset.focus?.toString() ?? "—"],
    ["Avg motivation", stats.mindset.motivation?.toString() ?? "—"],
  ];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center justify-between">
        <Link href="/insights" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden /> Insights
        </Link>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => router.push(`/reflection?month=${addMonths(month, -1)}`)}>
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next month" disabled={month >= current} onClick={() => router.push(`/reflection?month=${addMonths(month, 1)}`)}>
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
      </div>
      <Card>
        <Micro>Month in review</Micro>
        <h2 className="mt-1 font-display text-2xl font-bold">{monthLabel(month)}</h2>
        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tiles.map(([k, v]) => (
            <div key={k} className="rounded-[13px] bg-surface-2 px-4 py-3">
              <dt className="micro">{k}</dt>
              <dd className="num mt-1 truncate font-display text-[15px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Editor key={month} month={month} initial={{ wentWell: reflection?.wentWell ?? "", slipped: reflection?.slipped ?? "", change: reflection?.change ?? "", notes: reflection?.notes ?? "" }} />
    </div>
  );
}
