// Generates the app icons from the logo's stacked stones (blue on near-black), no dependencies.
// Writes PNGs for the PWA/Apple touch icon and an SVG favicon.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [10, 11, 14]; // --c-bg
const ACCENT = [61, 139, 253]; // --c-accent
// Same geometry as components/brand/logo.tsx (viewBox 0 0 172 172).
const STONES = [
  { cx: 87, cy: 26, rx: 23, ry: 15 },
  { cx: 86, cy: 61, rx: 42, ry: 17 },
  { cx: 88, cy: 102, rx: 63, ry: 19 },
  { cx: 86, cy: 148, rx: 86, ry: 24 },
];
const TOP = 11; // the stack spans y 11..172; centre it vertically
const SPAN = 172 - TOP;

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

/** Coverage (0..1) of a pixel by any stone, 4×4 supersampled for smooth edges. */
function coverage(px, py, scale, ox, oy) {
  let hit = 0;
  for (let sy = 0; sy < 4; sy++)
    for (let sx = 0; sx < 4; sx++) {
      const x = (px + (sx + 0.5) / 4 - ox) / scale;
      const y = (py + (sy + 0.5) / 4 - oy) / scale + TOP;
      if (STONES.some((s) => ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1)) hit++;
    }
  return hit / 16;
}

/** `fill` = share of the icon width the stack occupies. */
function icon(size, fill) {
  const scale = (size * fill) / 172;
  const ox = (size - 172 * scale) / 2;
  const oy = (size - SPAN * scale) / 2;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [0];
    for (let x = 0; x < size; x++) {
      const t = coverage(x, y, scale, ox, oy);
      row.push(...BG.map((v, i) => Math.round(v + (ACCENT[i] - v) * t)), 255);
    }
    rows.push(Buffer.from(row));
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

writeFileSync("public/icons/icon-192.png", icon(192, 0.66));
writeFileSync("public/icons/icon-512.png", icon(512, 0.66));
writeFileSync("public/icons/maskable-512.png", icon(512, 0.5)); // stays inside the maskable safe zone
writeFileSync("public/icons/apple-touch-icon.png", icon(180, 0.62));

const svgScale = (64 * 0.72) / 172;
const sx = (64 - 172 * svgScale) / 2;
const sy = (64 - SPAN * svgScale) / 2 - TOP * svgScale;
writeFileSync(
  "public/icons/icon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0A0B0E"/><g transform="translate(${sx.toFixed(2)} ${sy.toFixed(2)}) scale(${svgScale.toFixed(4)})" fill="#3D8BFD">${STONES.map((s) => `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}"/>`).join("")}</g></svg>\n`,
);
console.log("icons written");
