// No client-only imports here: the logo also renders in server components.
const cx = (...c: (string | undefined)[]) => c.filter(Boolean).join(" ");
import { STONES } from "./stones";

export { STONES };

/** The stones on their own: favicon, app header, small spaces. Uses the blue accent by default. */
export function StonesMark({ className, color = "var(--c-accent)" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 172 172" className={cx("shrink-0", className)} aria-hidden focusable="false">
      {STONES.map((s) => (
        <ellipse key={s.cy} {...s} fill={color} />
      ))}
    </svg>
  );
}

/**
 * STEADY wordmark: Poppins Bold capitals with the stones standing in for the "A".
 * Adapted to the dark theme: letters in the text colour, stones in the accent blue.
 * Size it with font-size (e.g. text-xl); everything scales in em.
 */
export function Logo({ className, letters = "var(--c-text)", stones = "var(--c-accent)" }: { className?: string; letters?: string; stones?: string }) {
  return (
    <span role="img" aria-label="Steady" className={cx("inline-flex items-baseline font-logo font-bold leading-none tracking-[-0.01em]", className)} style={{ color: letters }}>
      <span aria-hidden>STE</span>
      {/* Poppins cap height ≈ 0.7em, so the stone stack is 0.7em square and sits on the baseline. */}
      <svg viewBox="0 0 172 172" aria-hidden focusable="false" className="mx-[0.06em] inline-block h-[0.7em] w-[0.7em] self-baseline" style={{ verticalAlign: "baseline" }}>
        {STONES.map((s) => (
          <ellipse key={s.cy} {...s} fill={stones} />
        ))}
      </svg>
      <span aria-hidden>DY</span>
    </span>
  );
}
