"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WEEKDAY_SHORT, weekday } from "@/lib/domain/dates";
import type { Mindset } from "@/lib/types";

const LINES = [
  { key: "energy", name: "Energy", color: "var(--c-danger)" },
  { key: "focus", name: "Focus", color: "var(--c-accent)" },
  { key: "motivation", name: "Motivation", color: "var(--c-violet)" },
] as const;

/** Seven-day mindset lines. Unlogged days are gaps. */
export default function MindsetChart({ days, logs }: { days: string[]; logs: Mindset[] }) {
  const data = days.map((d) => {
    const l = logs.find((x) => x.date === d);
    return { day: WEEKDAY_SHORT[weekday(d)], energy: l?.energy ?? null, focus: l?.focus ?? null, motivation: l?.motivation ?? null };
  });
  const empty = logs.length === 0;
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: 12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--c-label)", fontSize: 11 }} />
        <YAxis domain={[0, 10]} hide />
        {!empty && (
          <Tooltip
            cursor={{ stroke: "rgba(255,255,255,0.12)" }}
            contentStyle={{ background: "var(--c-surface-2)", border: "1px solid var(--c-border-strong)", borderRadius: 12, fontSize: 12 }}
            labelStyle={{ color: "var(--c-text)" }}
          />
        )}
        {empty ? (
          <Line dataKey={() => 5} stroke="var(--c-dim)" strokeWidth={2} dot={false} isAnimationActive={false} />
        ) : (
          LINES.map((l) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.25} dot={{ r: 3, fill: l.color, strokeWidth: 0 }} connectNulls={false} animationDuration={800} />)
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}
