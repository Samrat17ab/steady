"use client";

import { Check, Snowflake } from "lucide-react";
import { motion } from "motion/react";
import type { CheckinStatus } from "@/lib/types";
import { cn } from "../ui/primitives";

export type DotState = CheckinStatus | "empty" | "future" | "unscheduled" | "before";

/** The 24px check dot. Colour is never the only signal: check icon, half fill, snowflake. */
export function CheckDotVisual({ state, size = 24 }: { state: DotState; size?: number }) {
  const s = { width: size, height: size };
  switch (state) {
    case "done":
      return (
        <motion.span
          key="done"
          initial={{ scale: 0.85 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.15 }}
          className="grid place-items-center rounded-full bg-accent text-on-accent shadow-[0_0_10px_var(--c-accent-glow)]"
          style={s}
        >
          <Check className="size-[58%]" strokeWidth={3.25} aria-hidden />
        </motion.span>
      );
    case "minimum":
      return (
        <motion.span
          key="min"
          initial={{ scale: 0.85 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.15 }}
          className="relative overflow-hidden rounded-full border-[1.5px] border-accent"
          style={{ ...s, background: "linear-gradient(90deg, var(--c-accent) 50%, transparent 50%)" }}
        />
      );
    case "frozen":
      return (
        <span className="grid place-items-center rounded-full border-[1.5px] border-frozen text-frozen" style={s}>
          <Snowflake className="size-3" aria-hidden />
        </span>
      );
    case "future":
      return <span className="rounded-full border-[1.5px] border-dim opacity-40" style={s} />;
    case "unscheduled":
      return (
        <span className="grid place-items-center" style={s}>
          <span className="size-1 rounded-full bg-dim" />
        </span>
      );
    case "before":
      return <span style={s} />;
    default:
      return <span className="rounded-full border-[1.5px] border-dim transition-colors group-hover:border-muted" style={s} />;
  }
}

export const statusWord = (s: DotState) =>
  ({ done: "done", minimum: "minimum", frozen: "frozen", empty: "not done", future: "upcoming", unscheduled: "not scheduled", before: "before start" })[s];

/** 44px round check button used on Today. */
export function CheckButton({ status, onClick, label, disabled }: { status: CheckinStatus | null; onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={status === "done" || status === "minimum"}
      className={cn("group grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-50")}
    >
      <CheckDotVisual state={status ?? "empty"} size={30} />
    </button>
  );
}
