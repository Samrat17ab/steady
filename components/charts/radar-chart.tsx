"use client";

import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from "recharts";

/** Life balance radar: 10 areas, 0–100. Areas without goals plot at 0 with a muted label. */
export default function LifeRadar({ data }: { data: { area: string; label: string; value: number; empty: boolean }[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <RadarChart data={data} outerRadius="72%">
        <PolarGrid stroke="rgba(255,255,255,0.08)" />
        <PolarAngleAxis
          dataKey="label"
          tick={(props: { x?: string | number; y?: string | number; payload?: { value?: unknown; index?: number }; textAnchor?: string }) => {
            const row = data[props.payload?.index ?? 0];
            return (
              <text x={props.x} y={props.y} textAnchor={(props.textAnchor ?? "middle") as "middle"} fontSize={10.5} fill={row?.empty ? "var(--c-label)" : "var(--c-text)"} fontFamily="var(--font-space-grotesk)">
                {String(props.payload?.value ?? "")}
              </text>
            );
          }}
        />
        <Radar dataKey="value" stroke="var(--c-accent)" strokeWidth={2} fill="var(--c-accent)" fillOpacity={0.22} animationDuration={800} />
      </RadarChart>
    </ResponsiveContainer>
  );
}
