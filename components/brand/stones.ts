/**
 * The four stacked stones from the Steady logo, measured from the brand PDF
 * (viewBox 0 0 172 172 = one cap-height square; the bottom stone sits on the baseline).
 * Shared by the React logo, the share image and scripts/make-icons.mjs.
 */
export const STONES = [
  { cx: 87, cy: 26, rx: 23, ry: 15 },
  { cx: 86, cy: 61, rx: 42, ry: 17 },
  { cx: 88, cy: 102, rx: 63, ry: 19 },
  { cx: 86, cy: 148, rx: 86, ry: 24 },
] as const;
