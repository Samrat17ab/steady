// Generates the PWA icons (blue check mark on near-black) as PNGs, no dependencies.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [10, 11, 14];
const ACCENT = [61, 139, 253];
const ON = [6, 16, 31];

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
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function icon(size, circleScale) {
  const rows = [];
  const c = size / 2, r = (size / 2) * circleScale;
  const s = r / 0.5; // check geometry relative to circle
  const p1 = [c - 0.22 * s, c + 0.01 * s], p2 = [c - 0.06 * s, c + 0.16 * s], p3 = [c + 0.23 * s, c - 0.15 * s];
  const w = 0.075 * s;
  for (let y = 0; y < size; y++) {
    const row = [0];
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      const inCircle = Math.max(0, Math.min(1, r - Math.hypot(px - c, py - c) + 0.5));
      const d = Math.min(segDist(px, py, ...p1, ...p2), segDist(px, py, ...p2, ...p3));
      const inCheck = Math.max(0, Math.min(1, w - d + 0.5)) * inCircle;
      const mix = (a, b, t) => Math.round(a + (b - a) * t);
      const base = BG.map((v, i) => mix(v, ACCENT[i], inCircle));
      row.push(...base.map((v, i) => mix(v, ON[i], inCheck)), 255);
    }
    rows.push(Buffer.from(row));
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
writeFileSync("public/icons/icon-192.png", icon(192, 0.78));
writeFileSync("public/icons/icon-512.png", icon(512, 0.78));
writeFileSync("public/icons/maskable-512.png", icon(512, 0.56));
writeFileSync("public/icons/apple-touch-icon.png", icon(180, 0.7));
console.log("icons written");
