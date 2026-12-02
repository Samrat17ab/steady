"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import { HABIT_COLORS, HABIT_COLOR_KEYS } from "@/lib/config";
import { orderedWeekdays } from "@/lib/domain/dates";
import type { Goal, Habit, Rhythm, WeekStart } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, cn, Field, Segmented } from "../ui/primitives";
import { useToast } from "../ui/toast";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface HabitDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  habit?: (Habit & { goalIds?: string[]; hasHistory?: boolean }) | null;
  presetRhythm?: Rhythm;
  today: string;
  weekStart: WeekStart;
}

export function HabitDialog(props: HabitDialogProps) {
  // Remount the form whenever the dialog opens for a different habit.
  return props.open ? <HabitForm key={props.habit?.id ?? `new-${props.presetRhythm}`} {...props} /> : null;
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-11 place-items-center rounded-full border border-border bg-surface-2 disabled:opacity-40">
        <Minus className="size-4" aria-hidden />
      </button>
      <output aria-live="polite" className="num w-10 text-center font-display text-xl font-bold">
        {value}
      </output>
      <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-11 place-items-center rounded-full border border-border bg-surface-2 disabled:opacity-40">
        <Plus className="size-4" aria-hidden />
      </button>
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

function HabitForm({ open, onOpenChange, habit, presetRhythm, today, weekStart }: HabitDialogProps) {
  const qc = useQueryClient();
  const toast = useToast();
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api<{ goals: Goal[] }>("/goals"), enabled: open });
  const [name, setName] = useState(habit?.name ?? "");
  const [color, setColor] = useState(habit?.color ?? "blue");
  const [rhythm, setRhythm] = useState<Rhythm>(habit?.rhythm ?? presetRhythm ?? "daily");
  const [days, setDays] = useState<number[]>(habit?.scheduleDays ?? [0, 1, 2, 3, 4, 5, 6]);
  const [target, setTarget] = useState(habit && habit.rhythm !== "daily" ? habit.targetCount : rhythm === "monthly" ? 1 : 3);
  const [minimum, setMinimum] = useState(habit?.minimumVersion ?? "");
  const [startDate, setStartDate] = useState(habit?.startDate ?? today);
  const [goalIds, setGoalIds] = useState<string[]>(habit?.goalIds ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const scheduleChanged = habit && (habit.rhythm !== rhythm || habit.scheduleDays.join() !== [...days].sort().join() || (rhythm !== "daily" && habit.targetCount !== target));
  const preset = (d: number[]) => setDays(d);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setErrors({ name: "Give the habit a name." });
    if (rhythm === "daily" && !days.length) return setErrors({ scheduleDays: "Pick at least one day." });
    setBusy(true);
    setErrors({});
    const body = { name: name.trim(), color, rhythm, scheduleDays: rhythm === "daily" ? days : [0, 1, 2, 3, 4, 5, 6], targetCount: rhythm === "daily" ? 1 : target, minimumVersion: minimum.trim() || null, startDate, goalIds };
    try {
      if (habit) await api(`/habits/${habit.id}`, { method: "PATCH", body });
      else await api("/habits", { method: "POST", body });
      await qc.invalidateQueries();
      toast.show({ message: habit ? "Habit saved." : "Habit added." });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setErrors(err.fields);
      else setErrors({ form: err instanceof Error ? err.message : "Couldn't save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={habit ? "Edit habit" : "New habit"} wide>
      <form onSubmit={save} className="flex flex-col gap-5" noValidate>
        <Field label="Name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus placeholder="e.g. Read 10 pages" />

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-muted">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {HABIT_COLOR_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={k}
                aria-pressed={color === k}
                onClick={() => setColor(k)}
                className={cn("grid size-11 place-items-center rounded-full border-2", color === k ? "border-text" : "border-transparent")}
              >
                <span className="grid size-7 place-items-center rounded-full" style={{ background: HABIT_COLORS[k] }}>
                  {color === k && <Check className="size-4 text-on-accent" strokeWidth={3} aria-hidden />}
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-muted">Rhythm</span>
          <Segmented label="Rhythm" value={rhythm} onChange={(r) => { setRhythm(r); if (r === "monthly" && target > 31) setTarget(1); if (r === "weekly" && target > 7) setTarget(3); }} options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} />
        </div>

        {rhythm === "daily" && (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Days</legend>
            <div className="flex gap-1.5">
              {orderedWeekdays(weekStart).map((d) => {
                const on = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-label={DAY_NAMES[d]}
                    aria-pressed={on}
                    onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d].sort())}
                    className={cn("grid size-11 place-items-center rounded-full font-display text-sm font-semibold", on ? "bg-accent text-on-accent" : "border border-border bg-surface-2 text-muted")}
                  >
                    {DAY_LETTERS[d]}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                ["Every day", [0, 1, 2, 3, 4, 5, 6]],
                ["Weekdays", [1, 2, 3, 4, 5]],
                ["Weekends", [0, 6]],
              ].map(([l, d]) => (
                <button key={l as string} type="button" onClick={() => preset(d as number[])} className="h-9 rounded-full border border-border px-3 text-[13px] text-muted hover:text-text">
                  {l as string}
                </button>
              ))}
            </div>
            {errors.scheduleDays && <p className="mt-2 text-[13px] text-danger">{errors.scheduleDays}</p>}
          </fieldset>
        )}
        {rhythm === "weekly" && <Stepper value={Math.min(target, 7)} min={1} max={7} onChange={setTarget} label="times per week" />}
        {rhythm === "monthly" && <Stepper value={target} min={1} max={31} onChange={setTarget} label="times per month" />}

        <Field label="Minimum version (optional)" maxLength={60} value={minimum} onChange={(e) => setMinimum(e.target.value)} placeholder="e.g. Read 1 page" hint="A tiny version that still keeps your streak on hard days." error={errors.minimumVersion} />

        {!!goals.data?.goals.filter((g) => g.status === "active").length && (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Link to goals (optional)</legend>
            <div className="flex flex-wrap gap-2">
              {goals.data.goals
                .filter((g) => g.status === "active")
                .map((g) => {
                  const on = goalIds.includes(g.id);
                  return (
                    <button key={g.id} type="button" aria-pressed={on} onClick={() => setGoalIds(on ? goalIds.filter((x) => x !== g.id) : [...goalIds, g.id])} className={cn("min-h-10 rounded-full border px-3.5 text-sm", on ? "border-accent bg-accent-soft" : "border-border bg-surface-2 text-muted")}>
                      {g.title}
                    </button>
                  );
                })}
            </div>
          </fieldset>
        )}

        <Field label="Start date" type="date" value={startDate} max={today} onChange={(e) => setStartDate(e.target.value)} error={errors.startDate} />

        {scheduleChanged && habit?.hasHistory && <p className="rounded-[13px] bg-accent-soft p-3 text-sm">Past check-ins stay. Percentages and streaks will recalculate.</p>}
        {errors.form && (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {habit ? "Save" : "Add habit"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
