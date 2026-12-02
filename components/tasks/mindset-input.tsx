"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Mindset } from "@/lib/types";
import { cn } from "../ui/primitives";
import { useToast } from "../ui/toast";

export const METRICS = [
  { key: "energy", label: "Energy", color: "var(--c-danger)" },
  { key: "focus", label: "Focus", color: "var(--c-accent)" },
  { key: "motivation", label: "Motivation", color: "var(--c-violet)" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];

type WithMindset = { mindset: Mindset | Mindset[] };

/** Saves a mindset value immediately, with optimistic cache updates for Today and Tasks. */
export function useMindsetMutation() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (v: Partial<Mindset> & { date: string }) => api("/mindset", { method: "PUT", body: v }),
    onMutate: (v) => {
      const snaps: [readonly unknown[], unknown][] = [];
      for (const key of [["today"], ["tasks"]]) {
        for (const [k, data] of qc.getQueriesData<WithMindset>({ queryKey: key })) {
          if (!data) continue;
          snaps.push([k, data]);
          if (Array.isArray(data.mindset)) {
            const list = data.mindset;
            const found = list.find((m) => m.date === v.date);
            const next = found ? list.map((m) => (m.date === v.date ? { ...m, ...v } : m)) : [...list, { energy: null, focus: null, motivation: null, ...v }];
            qc.setQueryData(k, { ...data, mindset: next });
          } else if (data.mindset?.date === v.date) qc.setQueryData(k, { ...data, mindset: { ...data.mindset, ...v } });
        }
      }
      return () => snaps.forEach(([k, d]) => qc.setQueryData(k, d));
    },
    onError: (e, _v, rollback) => {
      rollback?.();
      toast.show({ message: e instanceof Error ? e.message : "Couldn't save.", tone: "error" });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["insights"] });
    },
  });
}

/** Ten pills 1–10 per metric; tap to set, tap again to clear. */
export function MindsetPills({ value, date }: { value: Mindset; date: string }) {
  const m = useMindsetMutation();
  return (
    <div className="flex flex-col gap-4">
      {METRICS.map(({ key, label, color }) => (
        <div key={key} role="radiogroup" aria-label={label} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
            <span className="micro">{label}</span>
            <span className="num ml-auto font-display text-sm font-semibold">{value[key] ?? "—"}</span>
          </div>
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
              const active = value[key] === n;
              const filled = value[key] !== null && n <= (value[key] ?? 0);
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${label} ${n}`}
                  onClick={() => m.mutate({ date, [key]: active ? null : n })}
                  className={cn("num h-9 min-w-0 rounded-[10px] font-display text-[13px] font-semibold transition-colors md:h-10", active ? "bg-accent text-on-accent" : filled ? "bg-accent-soft text-text" : "bg-surface-2 text-muted hover:text-text")}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
