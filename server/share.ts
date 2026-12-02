import { ImageResponse } from "workers-og";
import { buildHeatmap, type HeatCell } from "../lib/domain/heatmap";
import { STONES } from "../components/brand/stones";
import { loadHabitData } from "./db";
import type { Env } from "./env";
import { errorResponse, ApiError } from "./http";
import { getSession } from "./session";

const FORMATS = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920] } as const;
const ACCENT = "61,139,253";

type Style = Record<string, string | number>;
type El = { type: string; props: { style: Style; children?: El | string | (El | string)[] } };
/** Plain satori element (no JSX, no HTML parsing). Every multi-child box is display:flex. */
const h = (style: Style, children?: El | string | (El | string)[]): El => ({ type: "div", props: { style: { display: "flex", ...style }, children } });

function cellStyle(c: HeatCell, size: number): Style {
  const base: Style = { width: size, height: size, borderRadius: Math.round(size / 4) };
  if (c.kind === "out") return base;
  if (c.kind === "score") return { ...base, background: c.level === 0 ? "#181B21" : `rgba(${ACCENT},${[0, 0.25, 0.45, 0.7, 1][c.level]})` };
  switch (c.status) {
    case "done":
      return { ...base, background: `rgb(${ACCENT})` };
    case "minimum":
      return { ...base, background: `rgba(${ACCENT},0.5)` };
    case "frozen":
      return { ...base, border: "2px solid #CBD5E1" };
    case "missed":
      return { ...base, background: "#181B21" };
    default:
      return base;
  }
}

/** 8C share image. Only ever renders the signed-in requester's own data. */
export async function shareHeatmap(request: Request, env: Env): Promise<Response> {
  try {
    const session = await getSession(env, request);
    if (!session) throw new ApiError(401, "unauthenticated", "Please log in again.");
    const url = new URL(request.url);
    const data = await loadHabitData(env, session.user);
    const year = Number(url.searchParams.get("year") ?? data.today.slice(0, 4));
    if (!Number.isInteger(year) || year < 2000 || year > Number(data.today.slice(0, 4))) throw new ApiError(422, "bad_year", "Choose a valid year.");
    const habitId = url.searchParams.get("habit") || null;
    const habit = habitId ? data.habits.find((h) => h.id === habitId && h.rhythm === "daily") : null;
    if (habitId && !habit) throw new ApiError(404, "not_found", "Habit not found.");
    const format = (url.searchParams.get("format") ?? "portrait") as keyof typeof FORMATS;
    const [width, height] = FORMATS[format] ?? FORMATS.portrait;
    const showName = url.searchParams.get("showName") === "1";
    const showHabit = url.searchParams.get("showHabit") !== "0";

    const map = buildHeatmap(data.habits, data.maps, year, data.today, data.weekStart, habit?.id);
    const inner = width - 120 - 62; // page padding + card padding and border
    const cols = map.weeks.length;
    const gap = 4;
    const size = Math.floor((inner - gap * (cols - 1)) / cols);
    const title = habit && showHabit ? habit.name : `${year} in habits`;
    const host = new URL(env.APP_URL || url.origin).host;
    // STEADY wordmark: Poppins capitals with the four stones standing in for the "A".
    const logo = (fontSize: number): El => {
      const cap = fontSize * 0.7;
      const k = cap / 172;
      const stones = h(
        { position: "relative", width: cap, height: cap, margin: `0 ${fontSize * 0.06}px ${fontSize * 0.2}px` },
        STONES.map((st) => h({ position: "absolute", left: (st.cx - st.rx) * k, top: (st.cy - st.ry) * k, width: 2 * st.rx * k, height: 2 * st.ry * k, borderRadius: "50%", background: `rgb(${ACCENT})` })),
      );
      return h({ alignItems: "flex-end", fontFamily: "Poppins", fontWeight: 700, fontSize, lineHeight: 1, color: "#F2F4F8" }, [h({}, "STE"), stones, h({}, "DY")]);
    };
    const stat = (label: string, value: string) =>
      h({ flexDirection: "column", gap: 8 }, [h({ fontSize: 72, fontWeight: 700, color: "#F2F4F8" }, value), h({ fontSize: 26, color: "#8A92A3", letterSpacing: 3 }, label)]);
    const header: El[] = [
      logo(40),
      h({ fontSize: 84, fontWeight: 700, lineHeight: 1.05 }, title),
    ];
    if (showName && session.user.display_name) header.push(h({ fontSize: 34, color: "#8A92A3" }, session.user.display_name));
    const tree = h({ flexDirection: "column", justifyContent: "space-between", width, height, background: "#0A0B0E", padding: 60, fontFamily: "Space Grotesk", color: "#F2F4F8" }, [
      h({ flexDirection: "column", gap: 20 }, header),
      h(
        { gap, padding: 30, background: "#121419", borderRadius: 28, border: "1px solid rgba(255,255,255,0.06)" },
        map.weeks.map((col) => h({ flexDirection: "column", gap }, col.map((c) => h(cellStyle(c, size))))),
      ),
      h({ justifyContent: "space-between" }, [stat("CHECK-INS", String(map.stats.checkins)), stat("ACTIVE DAYS", String(map.stats.activeDays)), stat("LONGEST STREAK", `${map.stats.longestStreak}d`)]),
      h({ fontSize: 26, color: "#767F92" }, host),
    ]);

    const fontUrl = (w: number) => new URL(`/steady/fonts/space-grotesk-${w}.woff`, url.origin);
    const [regular, bold, poppins] = await Promise.all([
      ...[500, 700].map(async (w) => (await env.ASSETS.fetch(fontUrl(w))).arrayBuffer()),
      env.ASSETS.fetch(new URL("/steady/fonts/poppins-700.woff", url.origin)).then((r) => r.arrayBuffer()),
    ]);
    const res = new ImageResponse(tree as unknown as React.ReactNode, {
      width,
      height,
      format: "png",
      fonts: [
        { name: "Space Grotesk", data: regular, weight: 500, style: "normal" },
        { name: "Space Grotesk", data: bold, weight: 700, style: "normal" },
        { name: "Poppins", data: poppins, weight: 700, style: "normal" },
      ],
    });
    const headers = new Headers(res.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Content-Disposition", `inline; filename="${year}-in-habits.png"`);
    return new Response(res.body, { status: 200, headers });
  } catch (e) {
    return errorResponse(e);
  }
}
