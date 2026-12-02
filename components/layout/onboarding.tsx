"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { STARTER_HABITS } from "@/lib/config";
import { todayIn } from "@/lib/domain/dates";
import type { Me } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, cn, Segmented } from "../ui/primitives";
import { TimezoneSelect } from "../ui/timezone-select";

export function Onboarding({ user }: { user: Me }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>(["Read 10 pages", "Meditation", "Gym"]);
  const [tz, setTz] = useState(user.timezone);
  const [weekStart, setWeekStart] = useState<"0" | "1">(String(user.weekStart) as "0" | "1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(skipAll = false) {
    setBusy(true);
    setError(null);
    try {
      if (!skipAll) {
        const today = todayIn(tz);
        for (const name of picked) {
          const s = STARTER_HABITS.find((h) => h.name === name)!;
          await api("/habits", {
            method: "POST",
            body: { name: s.name, color: s.color, rhythm: s.rhythm, targetCount: s.targetCount, minimumVersion: s.minimumVersion ?? null, startDate: today, scheduleDays: [0, 1, 2, 3, 4, 5, 6] },
          });
        }
      }
      await api("/me", { method: "PATCH", body: skipAll ? { onboarded: true } : { timezone: tz, weekStart: Number(weekStart), onboarded: true } });
      // Close first; refreshing the screens can happen behind it.
      setOpen(false);
      void qc.invalidateQueries();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const steps = ["Pick a few starter habits", "Your days and weeks"];
  return (
    <Modal open={open} onOpenChange={(o) => !o && finish(true)} title={steps[step]} description={`Step ${step + 1} of 2 · Everything can be changed later.`} wide>
      {step === 0 && (
        <div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Starter habits">
            {STARTER_HABITS.map((h) => {
              const on = picked.includes(h.name);
              return (
                <button
                  key={h.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== h.name) : [...p, h.name]))}
                  className={cn("flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors", on ? "border-accent bg-accent-soft text-text" : "border-border bg-surface-2 text-muted hover:text-text")}
                >
                  {on && <Check className="size-4 text-accent" aria-hidden />}
                  {h.name}
                  {h.rhythm !== "daily" && <span className="text-xs text-label">{h.rhythm === "weekly" ? `${h.targetCount}×/week` : "monthly"}</span>}
                </button>
              );
            })}
          </div>
          <button type="button" className="mt-4 text-sm text-muted underline-offset-4 hover:text-text hover:underline" onClick={() => { setPicked([]); setStep(1); }}>
            Start empty
          </button>
        </div>
      )}
      {step === 1 && (
        <div className="flex flex-col gap-5">
          <TimezoneSelect value={tz} onChange={setTz} />
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-muted">Week starts on</span>
            <Segmented label="Week starts on" value={weekStart} onChange={setWeekStart} options={[{ value: "0", label: "Sunday" }, { value: "1", label: "Monday" }]} />
          </div>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
      <div className="mt-6 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : finish(true))} disabled={busy}>
          {step ? "Back" : "Skip"}
        </Button>
        {step < 1 ? (
          <Button onClick={() => setStep(step + 1)}>Continue</Button>
        ) : (
          <Button onClick={() => finish(false)} loading={busy}>
            Finish
          </Button>
        )}
      </div>
    </Modal>
  );
}
