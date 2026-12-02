// Captures the Habits daily grid from a fresh demo account as a 1600×1000 WebP.
// Usage: node scripts/capture-screenshot.mjs [baseUrl] [outFile]
// Defaults: http://localhost:8788  →  public/screenshot-habits.webp
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:8788";
const out = process.argv[3] ?? "public/screenshot-habits.webp";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, timezoneId: "Asia/Kathmandu" });
await page.goto(`${base}/steady/demo`);
await page.waitForURL("**/today", { timeout: 30_000 });
// Last month: a full grid reads better than the first days of a new month.
const d = new Date();
const last = new Date(d.getFullYear(), d.getMonth() - 1, 1);
await page.goto(`${base}/steady/habits?month=${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}`);
await page.getByRole("grid").waitFor();
await page.waitForTimeout(1200);
// Hide the demo banner so the shot shows only the product.
await page.evaluate(() => [...document.querySelectorAll("div")].find((d) => d.textContent?.startsWith("You're in a demo") && d.children.length <= 2)?.remove());
const png = await page.screenshot({ type: "png" });
// Encode WebP in the browser (Playwright only writes PNG/JPEG).
const webp = await page.evaluate(async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d").drawImage(img, 0, 0);
  return c.toDataURL("image/webp", 0.9).split(",")[1];
}, png.toString("base64"));
writeFileSync(out, Buffer.from(webp, "base64"));
await browser.close();
console.log(`wrote ${out}`);
