"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Flame, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { AREAS } from "@/lib/config";
import { formatPercent } from "@/lib/domain/completion";
import { allStepsDone, deadlineLabel, deadlineState } from "@/lib/domain/goals";
import type { Goal } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, Card, cn, Dot, ErrorState, Micro, Ring, Skeleton } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { ProgressBar } from "./shared";

interface GoalResponse {
  goal: Goal;
  linked: { id: string; name: string; color: string; rhythm: string; percent30: number | null; currentLabel: string }[];
  habits: { id: string; name: string; color: string }[];
  today: string;
}

/** Text that saves on blur. */
function InlineText({ value, onSave, label, multiline, max, className }: { value: string; onSave: (v: string) => void; label: string; multiline?: boolean; max: number; className?: string }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(value);
  }
  const common = {
    "aria-label": label,
    value: draft,
    maxLength: max,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => draft.trim() !== value && onSave(draft.trim()),
    className: cn("w-full rounded-[10px] bg-transparent px-2 py-1 -mx-2 hover:bg-surface-2 focus:bg-surface-2 focus:outline-none focus:ring-1 focus:ring-accent", className),
  };
  return multiline ? <textarea {...common} rows={2} placeholder="Why it matters" className={cn(common.className, "resize-none text-muted")} /> : <input {...common} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />;
}

export function GoalDetail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["goal", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<GoalResponse>(`/goals/${id}`), enabled: !!id });
  const [newStep, setNewStep] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const setGoal = (goal: Goal) => {
    const prev = qc.getQueryData<GoalResponse>(key);
    if (prev) qc.setQueryData<GoalResponse>(key, { ...prev, goal });
    qc.invalidateQueries({ queryKey: ["goals"] });
  };
  const run = useMutation({
    mutationFn: (fn: () => Promise<{ goal: Goal }>) => fn(),
    onSuccess: (r) => {
      setGoal(r.goal);
      if (r.goal.status === "active" && allStepsDone(r.goal) && !allStepsDone(q.data!.goal)) {
        toast.show({
          message: "All steps done. Mark goal complete?",
          action: { label: "Complete", onClick: () => run.mutate(() => api(`/goals/${id}`, { method: "PATCH", body: { status: "completed" } })) },
        });
      }
    },
    onError: (e) => toast.show({ message: errorMessage(e), tone: "error" }),
  });

  if (!id || q.isError) return <ErrorState message="This goal couldn't be found." onRetry={id ? () => q.refetch() : undefined} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const { goal, linked, habits, today } = q.data;
  const patch = (body: Record<string, unknown>) => run.mutate(() => api(`/goals/${id}`, { method: "PATCH", body }));
  const dl = deadlineLabel(deadlineState(goal, today));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href="/goals" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> All goals
      </Link>
      <Card className="flex flex-col gap-5">
        <div className="flex items-start gap-5">
          <Ring percent={goal.progress} size={96} label={`${goal.progress}% complete`} />
          <div className="min-w-0 flex-1">
            <InlineText value={goal.title} label="Goal title" max={80} onSave={(v) => v && patch({ title: v })} className="font-display text-xl font-bold md:text-2xl" />
            <InlineText value={goal.why ?? ""} label="Why it matters" max={280} multiline onSave={(v) => patch({ why: v || null })} className="mt-1 text-sm" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            Area
            <select value={goal.area} onChange={(e) => patch({ area: e.target.value })} className="h-11 rounded-[13px] border border-border bg-surface-2 px-3 text-[15px] text-text">
              {AREAS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span className="flex justify-between">
              Deadline {dl && <span className={deadlineState(goal, today).kind === "overdue" ? "text-danger" : "text-label"}>{dl}</span>}
            </span>
            <input type="date" value={goal.deadline ?? ""} onChange={(e) => patch({ deadline: e.target.value || null })} className="h-11 rounded-[13px] border border-border bg-surface-2 px-3 text-[15px] text-text" />
          </label>
        </div>
        {!goal.steps.length && (
          <label className="flex flex-col gap-2 text-[13px] font-medium text-muted">
            <span className="flex justify-between">
              Progress <span className="num text-text">{goal.manualProgress ?? 0}%</span>
            </span>
            <input type="range" min={0} max={100} step={5} defaultValue={goal.manualProgress ?? 0} onPointerUp={(e) => patch({ manualProgress: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => patch({ manualProgress: Number((e.target as HTMLInputElement).value) })} className="accent-[var(--c-accent)]" />
          </label>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <Micro>Steps</Micro>
          {goal.steps.length > 0 && (
            <span className="num text-xs text-muted">
              {goal.steps.filter((s) => s.done).length}/{goal.steps.length}
            </span>
          )}
        </div>
        {goal.steps.length > 0 && <ProgressBar percent={goal.progress} label="Steps progress" />}
        <ul className="mt-3 flex flex-col gap-1.5">
          {goal.steps.map((s, i) => (
            <li key={s.id} className="group flex min-h-11 items-center gap-2 rounded-[12px] bg-surface-2 py-1 pl-1.5 pr-1">
              <button type="button" role="checkbox" aria-checked={s.done} aria-label={s.title} onClick={() => run.mutate(() => api(`/goal-steps/${s.id}`, { method: "PATCH", body: { done: !s.done } }))} className="grid size-9 place-items-center">
                <span className={cn("grid size-[18px] place-items-center rounded-[5px] border-[1.5px]", s.done ? "border-accent bg-accent text-on-accent" : "border-dim")}>{s.done && <Check className="size-3" strokeWidth={3.5} aria-hidden />}</span>
              </button>
              <span className={cn("flex-1 text-sm", s.done && "text-muted line-through")}>{s.title}</span>
              <button type="button" aria-label={`Move ${s.title} up`} disabled={!i} onClick={() => { const ids = goal.steps.map((x) => x.id); [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; run.mutate(() => api(`/goals/${id}/steps/reorder`, { method: "POST", body: { ids } })); }} className="grid size-9 place-items-center rounded-full text-muted disabled:opacity-30">
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Move ${s.title} down`} disabled={i === goal.steps.length - 1} onClick={() => { const ids = goal.steps.map((x) => x.id); [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; run.mutate(() => api(`/goals/${id}/steps/reorder`, { method: "POST", body: { ids } })); }} className="grid size-9 place-items-center rounded-full text-muted disabled:opacity-30">
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Delete ${s.title}`} onClick={() => run.mutate(() => api(`/goal-steps/${s.id}`, { method: "DELETE" }))} className="grid size-9 place-items-center rounded-full text-muted hover:text-danger">
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const t = newStep.trim();
            if (!t) return;
            run.mutate(() => api(`/goals/${id}/steps`, { method: "POST", body: { title: t } }));
            setNewStep("");
          }}
        >
          <input value={newStep} maxLength={80} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a step" aria-label="New step" className="h-11 min-w-0 flex-1 rounded-[13px] border border-border bg-surface-2 px-3.5 text-[15px] placeholder:text-dim focus:border-accent focus:outline-none" />
          <Button type="submit" variant="subtle" size="icon" aria-label="Add step">
            <Plus className="size-4" aria-hidden />
          </Button>
        </form>
      </Card>

      <Card>
        <Micro className="mb-3 block">Linked habits</Micro>
        {linked.length ? (
          <ul className="flex flex-col gap-2">
            {linked.map((h) => (
              <li key={h.id} className="flex min-h-11 items-center gap-3 text-sm">
                <Dot color={h.color} />
                <span className="flex-1">{h.name}</span>
                <span className="num text-muted">{formatPercent(h.percent30)} · 30d</span>
                <span className="num inline-flex items-center gap-1 text-muted">
                  <Flame className="size-3.5 text-flame" aria-hidden />
                  {h.currentLabel}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No habits linked yet.</p>
        )}
        {habits.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Choose linked habits">
            {habits.map((h) => {
              const on = goal.habitIds.includes(h.id);
              return (
                <button key={h.id} type="button" aria-pressed={on} onClick={() => run.mutate(async () => { const r = await api<{ goal: Goal }>(`/goals/${id}`, { method: "PATCH", body: { habitIds: on ? goal.habitIds.filter((x) => x !== h.id) : [...goal.habitIds, h.id] } }); qc.invalidateQueries({ queryKey: key }); return r; })} className={cn("flex min-h-9 items-center gap-2 rounded-full border px-3 text-[13px]", on ? "border-accent bg-accent-soft" : "border-border text-muted")}>
                  <Dot color={h.color} />
                  {h.name}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        {goal.status !== "completed" ? (
          <Button onClick={() => patch({ status: "completed" })}>
            <Check className="size-4" aria-hidden /> Mark complete
          </Button>
        ) : (
          <Button variant="subtle" onClick={() => patch({ status: "active" })}>
            Reopen goal
          </Button>
        )}
        {goal.status !== "archived" && (
          <Button variant="subtle" onClick={() => { patch({ status: "archived" }); toast.show({ message: "Goal archived.", action: { label: "Undo", onClick: () => patch({ status: "active" }) } }); }}>
            Archive
          </Button>
        )}
        <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
          Delete
        </Button>
      </div>

      <Modal open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete this goal?" description="Its steps and habit links are removed. Your habits stay.">
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await api(`/goals/${id}`, { method: "DELETE" });
              await qc.invalidateQueries({ queryKey: ["goals"] });
              router.push("/goals");
            }}
          >
            Delete goal
          </Button>
        </div>
      </Modal>
    </div>
  );
}
