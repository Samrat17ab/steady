"use client";

import { Brain, Briefcase, Compass, GraduationCap, Heart, HeartPulse, House, Palette, Users, Wallet, type LucideIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import { AREAS } from "@/lib/config";
import type { Goal } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, cn, Dot, Field, Textarea } from "../ui/primitives";
import { useToast } from "../ui/toast";

export const AREA_ICONS: Record<string, LucideIcon> = {
  health: HeartPulse,
  mind: Brain,
  career: Briefcase,
  finances: Wallet,
  learning: GraduationCap,
  relationships: Heart,
  family: Users,
  creativity: Palette,
  home: House,
  fun: Compass,
};

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function GoalDialog({ open, onOpenChange, habits, presetArea }: { open: boolean; onOpenChange: (o: boolean) => void; habits: { id: string; name: string; color: string }[]; presetArea?: string | null }) {
  return open ? <GoalForm onOpenChange={onOpenChange} habits={habits} presetArea={presetArea} /> : null;
}

function GoalForm({ onOpenChange, habits, presetArea }: { onOpenChange: (o: boolean) => void; habits: { id: string; name: string; color: string }[]; presetArea?: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [area, setArea] = useState(presetArea ?? "health");
  const [why, setWhy] = useState("");
  const [deadline, setDeadline] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [stepDraft, setStepDraft] = useState("");
  const [habitIds, setHabitIds] = useState<string[]>([]);
  const [manual, setManual] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const addStep = () => {
    const t = stepDraft.trim();
    if (t && steps.length < 30) setSteps([...steps, t]);
    setStepDraft("");
  };
  const move = (i: number, dir: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setSteps(next);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setErrors({ title: "Give the goal a title." });
    setBusy(true);
    try {
      await api<{ goal: Goal }>("/goals", { method: "POST", body: { title: title.trim(), area, why: why.trim() || null, deadline: deadline || null, steps, habitIds, manualProgress: steps.length ? null : manual } });
      await qc.invalidateQueries({ queryKey: ["goals"] });
      toast.show({ message: "Goal added." });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setErrors(err.fields);
      else setErrors({ form: err instanceof Error ? err.message : "Couldn't save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onOpenChange={onOpenChange} title="New goal" wide>
      <form onSubmit={save} className="flex flex-col gap-5" noValidate>
        <Field label="Title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} autoFocus placeholder="e.g. Run a half marathon" />
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
          Area
          <select value={area} onChange={(e) => setArea(e.target.value)} className="h-11 rounded-[13px] border border-border bg-surface-2 px-3 text-[15px] text-text">
            {AREAS.map((a) => (
              <option key={a.key} value={a.key}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <Textarea label="Why it matters (optional)" maxLength={280} value={why} onChange={(e) => setWhy(e.target.value)} className="[&_textarea]:min-h-20" />
        <Field label="Deadline (optional)" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-medium text-muted">Steps</legend>
          {steps.map((s, i) => (
            <div key={`${s}-${i}`} className="flex min-h-11 items-center gap-1 rounded-[12px] bg-surface-2 pl-3.5 pr-1">
              <span className="flex-1 text-sm">{s}</span>
              <button type="button" aria-label={`Move ${s} up`} disabled={!i} onClick={() => move(i, -1)} className="grid size-9 place-items-center rounded-full text-muted disabled:opacity-30">
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Move ${s} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)} className="grid size-9 place-items-center rounded-full text-muted disabled:opacity-30">
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Remove ${s}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-full text-muted hover:text-danger">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <input
              value={stepDraft}
              maxLength={80}
              onChange={(e) => setStepDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addStep();
                }
              }}
              placeholder="Add a step"
              aria-label="New step"
              className="h-11 min-w-0 flex-1 rounded-[13px] border border-border bg-surface-2 px-3.5 text-[15px] placeholder:text-dim focus:border-accent focus:outline-none"
            />
            <Button type="button" variant="subtle" size="icon" aria-label="Add step" onClick={addStep}>
              <Plus className="size-4" aria-hidden />
            </Button>
          </div>
        </fieldset>
        {!steps.length && (
          <label className="flex flex-col gap-2 text-[13px] font-medium text-muted">
            <span className="flex justify-between">
              Progress <span className="num text-text">{manual}%</span>
            </span>
            <input type="range" min={0} max={100} step={5} value={manual} onChange={(e) => setManual(Number(e.target.value))} className="accent-[var(--c-accent)]" />
          </label>
        )}
        {!!habits.length && (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Linked habits (optional)</legend>
            <div className="flex flex-wrap gap-2">
              {habits.map((h) => {
                const on = habitIds.includes(h.id);
                return (
                  <button key={h.id} type="button" aria-pressed={on} onClick={() => setHabitIds(on ? habitIds.filter((x) => x !== h.id) : [...habitIds, h.id])} className={cn("flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm", on ? "border-accent bg-accent-soft" : "border-border bg-surface-2 text-muted")}>
                    <Dot color={h.color} />
                    {h.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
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
            Add goal
          </Button>
        </div>
      </form>
    </Modal>
  );
}
