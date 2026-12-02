"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import type { CheckinStatus, HabitStats, MeResponse } from "./types";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<MeResponse>("/me") });

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      addEventListener("online", cb);
      addEventListener("offline", cb);
      return () => {
        removeEventListener("online", cb);
        removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export interface CheckinVars {
  habitId: string;
  date: string;
  status: CheckinStatus | null;
  previous: CheckinStatus | null;
}

/** The single check-in mutation used by Today and Habits; callers apply their own optimistic cache edits. */
export function useCheckinMutation(opts: { onOptimistic: (v: CheckinVars) => () => void; onError?: (message: string) => void }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: CheckinVars) => api<{ stats: HabitStats }>("/checkins", { method: "PUT", body: { habitId: v.habitId, date: v.date, status: v.status } }),
    onMutate: (v) => ({ rollback: opts.onOptimistic(v) }),
    onError: (e, _v, ctx) => {
      ctx?.rollback();
      opts.onError?.(e instanceof Error ? e.message : "Couldn't save that.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["today"] });
      qc.invalidateQueries({ queryKey: ["grid"] });
      qc.invalidateQueries({ queryKey: ["insights"] });
    },
  });
}

export function useLocalTimezone(): string {
  return useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    () => "UTC",
  );
}
