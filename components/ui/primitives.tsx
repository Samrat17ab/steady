"use client";

import { clsx, type ClassValue } from "clsx";
import { motion, useReducedMotion } from "motion/react";
import { forwardRef, useId } from "react";
import { twMerge } from "tailwind-merge";
import * as RTooltip from "@radix-ui/react-tooltip";
import { Loader2 } from "lucide-react";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "subtle" | "danger"; size?: "md" | "sm" | "icon"; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-display font-semibold transition-[background,box-shadow,color] disabled:cursor-not-allowed disabled:opacity-50",
        size === "md" && "h-11 px-5 text-sm",
        size === "sm" && "h-9 px-3.5 text-[13px]",
        size === "icon" && "size-11",
        variant === "primary" && "bg-accent text-on-accent hover:bg-accent-hover hover:shadow-glow active:bg-accent-press",
        variant === "ghost" && "text-muted hover:bg-surface-2 hover:text-text",
        variant === "subtle" && "border border-border bg-surface-2 text-text hover:border-border-strong",
        variant === "danger" && "bg-danger text-on-accent hover:brightness-110",
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" }) {
  return (
    <section className={cn("card p-5 md:p-6", className)} {...rest}>
      {children}
    </section>
  );
}

export const Micro = ({ className, children, ...rest }: React.HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn("micro", className)} {...rest}>
    {children}
  </span>
);

/** SVG progress ring: 8px stroke, round caps, animates from 0 over 600ms. */
export function Ring({ percent, size = 120, stroke = 8, label, children, className }: { percent: number; size?: number; stroke?: number; label?: string; children?: React.ReactNode; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const reduce = useReducedMotion();
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(p)}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-surface-2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--c-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: reduce ? c - (p / 100) * c : c }}
          animate={{ strokeDashoffset: c - (p / 100) * c }}
          transition={{ duration: reduce ? 0 : 0.6, ease: "easeOut" }}
          style={{ opacity: p === 0 ? 0 : 1 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children ?? <span className="num font-display text-xl font-bold">{Math.round(p)}%</span>}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex h-11 rounded-full border border-border bg-surface-2 p-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const i = options.findIndex((x) => x.value === value);
              if (e.key === "ArrowRight" || e.key === "ArrowDown") onChange(options[(i + 1) % options.length].value);
              if (e.key === "ArrowLeft" || e.key === "ArrowUp") onChange(options[(i - 1 + options.length) % options.length].value);
            }}
            tabIndex={active ? 0 : -1}
            className={cn(
              "relative flex-1 rounded-full font-display text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors",
              active ? "text-on-accent" : "text-muted hover:text-text",
            )}
          >
            {active && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-accent" transition={{ duration: 0.2 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content side={side} sideOffset={6} className="z-[70] max-w-64 rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-xs text-text shadow-lg">
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: React.ReactNode; trailing?: React.ReactNode };

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, error, hint, trailing, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fid} className="text-[13px] font-medium text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error}
          aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          className={cn(
            "h-11 w-full rounded-[13px] border bg-surface-2 px-3.5 text-[15px] text-text placeholder:text-dim focus:border-accent focus:outline-none",
            error ? "border-danger" : "border-border",
            trailing && "pr-12",
          )}
          {...rest}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {error ? (
        <p id={`${fid}-err`} className="text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <div id={`${fid}-hint`} className="text-[13px] text-muted">
          {hint}
        </div>
      ) : null}
    </div>
  );
});

export function Textarea({ label, className, id, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fid} className="font-display text-sm font-semibold">
        {label}
      </label>
      <textarea id={fid} className="min-h-28 w-full resize-y rounded-[13px] border border-border bg-surface-2 p-3.5 text-[15px] leading-relaxed text-text placeholder:text-dim focus:border-accent focus:outline-none" {...rest} />
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-[15px] font-medium">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-50", checked ? "border-accent bg-accent" : "border-border-strong bg-surface-2")}
      >
        <span className={cn("absolute top-0.5 size-5.5 rounded-full transition-transform", checked ? "translate-x-5.5 bg-on-accent" : "translate-x-0.5 bg-muted")} />
      </button>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[13px] bg-surface-2", className)} aria-hidden />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-muted">{message}</p>
      {onRetry && (
        <Button variant="subtle" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Card>
  );
}

/** Dim rings and one helpful line. */
export function EmptyRings({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <div className="flex gap-2" aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="size-6 rounded-full border-[1.5px] border-dim" />
        ))}
      </div>
      {children}
    </div>
  );
}

export const habitColor = (key: string) =>
  ({ blue: "#3D8BFD", violet: "#A78BFA", pink: "#F472B6", coral: "#F2675E", orange: "#FF8A3D", amber: "#FFC940", green: "#34D399", cyan: "#22D3EE" })[key] ?? "#3D8BFD";

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ background: habitColor(color) }} />;
}
