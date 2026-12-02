"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface HeroPoint {
  label: string;
  tick: string;
  value: number | null;
}

function ScrubLabel({ active, payload }: { active?: boolean; payload?: { payload: HeroPoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-center shadow-lg">
      <p className="micro">{p.label}</p>
      <p className="num font-display text-lg font-bold text-accent">{p.value === null ? "—" : `${p.value}%`}</p>
    </div>
  );
}

/** Smooth area chart with pointer and touch scrubbing (Recharts tracks touchmove). */
export default function HeroChart({ points }: { points: HeroPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={points} margin={{ top: 16, right: 8, left: 8, bottom: 0 }}>
        <defs>
          <linearGradient id="hero-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--c-accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--c-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="tick" tickLine={false} axisLine={false} tick={{ fill: "var(--c-label)", fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
        <YAxis domain={[0, 100]} hide />
        <Tooltip content={<ScrubLabel />} cursor={{ stroke: "rgba(255,255,255,0.25)", strokeWidth: 1 }} position={{ y: 0 }} />
        <Area
          type="monotone"
          dataKey="value"
          stroke="var(--c-accent)"
          strokeWidth={2.5}
          fill="url(#hero-fill)"
          connectNulls
          dot={false}
          activeDot={{ r: 5, fill: "var(--c-surface)", stroke: "var(--c-accent)", strokeWidth: 2 }}
          animationDuration={800}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
