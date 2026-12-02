import { diffDays } from "./dates";

export interface GoalLike {
  id: string;
  area: string;
  status: "active" | "completed" | "archived";
  deadline: string | null;
  manualProgress: number | null;
  steps: { done: boolean }[];
}

/** R11: steps drive progress when there are any, otherwise manualProgress. */
export function goalProgress(goal: Pick<GoalLike, "steps" | "manualProgress">): number {
  if (goal.steps.length) return Math.round((goal.steps.filter((s) => s.done).length / goal.steps.length) * 100);
  return goal.manualProgress ?? 0;
}

export type DeadlineState = { kind: "none" } | { kind: "left"; days: number } | { kind: "today" } | { kind: "overdue"; days: number } | { kind: "done" };

export function deadlineState(goal: Pick<GoalLike, "deadline" | "status">, today: string): DeadlineState {
  if (goal.status === "completed") return { kind: "done" };
  if (!goal.deadline) return { kind: "none" };
  const days = diffDays(goal.deadline, today);
  if (days > 0) return { kind: "left", days };
  if (days === 0) return { kind: "today" };
  return { kind: "overdue", days: -days };
}

export function deadlineLabel(s: DeadlineState): string | null {
  switch (s.kind) {
    case "left":
      return `${s.days} day${s.days === 1 ? "" : "s"} left`;
    case "today":
      return "Due today";
    case "overdue":
      return `Overdue by ${s.days} day${s.days === 1 ? "" : "s"}`;
    case "done":
      return "Completed";
    default:
      return null;
  }
}

/** Area progress = average of the area's active goals; null when it has none. */
export function areaProgress(goals: GoalLike[], area: string): number | null {
  const active = goals.filter((g) => g.area === area && g.status === "active");
  if (!active.length) return null;
  return Math.round(active.reduce((a, g) => a + goalProgress(g), 0) / active.length);
}

export const allStepsDone = (goal: Pick<GoalLike, "steps">) => goal.steps.length > 0 && goal.steps.every((s) => s.done);
