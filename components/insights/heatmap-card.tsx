"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, Download, Share2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { BASE_PATH } from "@/lib/config";
import { formatPercent } from "@/lib/domain/completion";
import { longDate, WEEKDAY_SHORT } from "@/lib/domain/dates";
import type { Heatmap, HeatCell } from "@/lib/domain/heatmap";
import type { WeekStart } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, Card, cn, Micro, Segmented, Skeleton, Toggle } from "../ui/primitives";
import { useToast } from "../ui/toast";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const OPACITY = [0, 0.25, 0.45, 0.7, 1];

interface HeatmapResponse {
  heatmap: Heatmap;
  years: number[];
  habits: { id: string; name: string }[];
  weekStart: WeekStart;
}

function cellTitle(c: HeatCell): string {
  if (c.kind === "out") return "";
  if (c.kind === "score") return `${longDate(c.date)}: ${c.score === null ? "no score" : `${c.score}%`}`;
  return `${longDate(c.date)}: ${c.status === "missed" ? "missed" : c.status}`;
}

function Cell({ c }: { c: HeatCell }) {
  const base = "size-[11px] rounded-[3px] md:size-3";
  if (c.kind === "out") return <span className={base} />;
  if (c.kind === "score") return <span title={cellTitle(c)} className={cn(base, c.level === 0 && "bg-surface-2")} style={c.level ? { background: `rgba(61,139,253,${OPACITY[c.level]})` } : undefined} />;
  const s = c.status;
  return (
    <span
      title={cellTitle(c)}
      className={cn(base, s === "missed" && "bg-surface-2", s === "frozen" && "border border-frozen", s === "done" && "bg-accent")}
      style={s === "minimum" ? { background: "linear-gradient(90deg, var(--c-accent) 50%, var(--c-surface-2) 50%)" } : undefined}
    />
  );
}

function ShareDialog({ open, onOpenChange, year, habit, habitName }: { open: boolean; onOpenChange: (o: boolean) => void; year: number; habit: string; habitName: string | null }) {
  const toast = useToast();
  const [format, setFormat] = useState<"portrait" | "square" | "story">("portrait");
  const [showName, setShowName] = useState(false);
  const [showHabit, setShowHabit] = useState(true);
  const src = `${BASE_PATH}/api/share/heatmap?year=${year}&habit=${habit}&format=${format}&showName=${showName ? 1 : 0}&showHabit=${showHabit ? 1 : 0}`;
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const getBlob = async () => {
    const r = await fetch(src, { credentials: "same-origin" });
    if (!r.ok) throw new Error("Couldn't create the image.");
    return r.blob();
  };
  const ready = loaded === src;
  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([new Blob()], "x.png", { type: "image/png" })] });
  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window;

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Share your year" description="Only this heatmap and three totals. No tasks, mindset scores or other habits." wide>
      <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
        <div className="grid min-h-64 place-items-center rounded-[14px] bg-bg p-3">
          {failed === src ? (
            <p className="text-sm text-danger">Couldn&apos;t create the image.</p>
          ) : (
            <>
              {!ready && <Skeleton className="h-64 w-48" />}
              <img key={src} src={src} alt="Preview of the share image" onLoad={() => setLoaded(src)} onError={() => setFailed(src)} className={cn("max-h-[420px] w-auto rounded-lg", !ready && "hidden")} />
            </>
          )}
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-muted">Format</span>
            <Segmented label="Image format" value={format} onChange={setFormat} options={[{ value: "portrait", label: "Portrait" }, { value: "square", label: "Square" }, { value: "story", label: "Story" }]} />
          </div>
          {habitName && <Toggle checked={showHabit} onChange={setShowHabit} label="Show habit name" />}
          <Toggle checked={showName} onChange={setShowName} label="Show my display name" />
          <div className="mt-auto flex flex-col gap-2">
            <Button
              disabled={!ready}
              onClick={() => {
                const a = document.createElement("a");
                a.href = src;
                a.download = `${year}-in-habits.png`;
                a.click();
              }}
            >
              <Download className="size-4" aria-hidden /> Download PNG
            </Button>
            {canShare && (
              <Button variant="subtle" disabled={!ready} onClick={async () => { try { const b = await getBlob(); await navigator.share({ files: [new File([b], `${year}-in-habits.png`, { type: "image/png" })], title: `${year} in habits` }); } catch { /* cancelled */ } }}>
                <Share2 className="size-4" aria-hidden /> Share
              </Button>
            )}
            {canCopy && (
              <Button
                variant="subtle"
                disabled={!ready}
                onClick={async () => {
                  try {
                    await navigator.clipboard.write([new ClipboardItem({ "image/png": getBlob() })]);
                    toast.show({ message: "Image copied." });
                  } catch {
                    toast.show({ message: "Couldn't copy the image.", tone: "error" });
                  }
                }}
              >
                <Copy className="size-4" aria-hidden /> Copy image
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** 8C: Year in habits. */
export function HeatmapCard({ isDemo }: { isDemo: boolean }) {
  const [year, setYear] = useState<number | null>(null);
  const [habit, setHabit] = useState("");
  const [sharing, setSharing] = useState(false);
  const q = useQuery({ queryKey: ["insights", "heatmap", year, habit], queryFn: () => api<HeatmapResponse>(`/insights/heatmap?${year ? `year=${year}&` : ""}habit=${habit}`) });
  const d = q.data;
  const y = year ?? d?.heatmap.year ?? new Date().getFullYear();
  const labelRows = d ? [1, 3, 5].map((i) => ({ i, label: WEEKDAY_SHORT[(i + d.weekStart) % 7] })) : [];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Micro>Year in habits</Micro>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Year" value={y} onChange={(e) => setYear(Number(e.target.value))} className="h-10 rounded-full border border-border bg-surface-2 px-3 text-sm">
            {(d?.years ?? [y]).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label="Habit" value={habit} onChange={(e) => setHabit(e.target.value)} className="h-10 max-w-44 rounded-full border border-border bg-surface-2 px-3 text-sm">
            <option value="">All habits</option>
            {d?.habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <Button size="sm" variant="subtle" onClick={() => setSharing(true)} disabled={!d} title={isDemo ? "Share works in the demo too" : undefined}>
            <Share2 className="size-3.5" aria-hidden /> Share
          </Button>
        </div>
      </div>
      {!d ? (
        <Skeleton className="h-36" />
      ) : (
        <>
          <div className="scroll-x pb-2">
            <div className="inline-flex flex-col gap-1 [--hm-cell:11px] md:[--hm-cell:12px]" role="img" aria-label={`${y} heatmap: ${d.heatmap.stats.checkins} check-ins on ${d.heatmap.stats.activeDays} active days. Average day score ${formatPercent(d.heatmap.stats.averageScore)}.`}>
              <div className="relative ml-9 h-4">
                {d.heatmap.monthStarts.map((m) => (
                  <span key={m.month} className="micro absolute text-[9px]" style={{ left: `calc(${m.week} * (var(--hm-cell) + 3px))` }}>
                    {MONTHS[m.month]}
                  </span>
                ))}
              </div>
              <div className="flex gap-[3px]">
                <div className="mr-1 flex w-7 flex-col gap-[3px]">
                  {Array.from({ length: 7 }, (_, i) => (
                    <span key={i} className="micro h-[11px] text-[9px] leading-[11px] md:h-3 md:leading-3">
                      {labelRows.find((r) => r.i === i)?.label ?? ""}
                    </span>
                  ))}
                </div>
                {d.heatmap.weeks.map((col, w) => (
                  <div key={w} className="flex flex-col gap-[3px]">
                    {col.map((c) => (
                      <Cell key={c.date} c={c} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Check-ins", d.heatmap.stats.checkins],
              ["Active days", d.heatmap.stats.activeDays],
              ["Longest streak", `${d.heatmap.stats.longestStreak}d`],
              ["Avg day score", formatPercent(d.heatmap.stats.averageScore)],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-[13px] bg-surface-2 px-4 py-3">
                <dt className="micro">{k}</dt>
                <dd className="num mt-1 font-display text-xl font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <ShareDialog open={sharing} onOpenChange={setSharing} year={y} habit={habit} habitName={d?.habits.find((h) => h.id === habit)?.name ?? null} />
    </Card>
  );
}
