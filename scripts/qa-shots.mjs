// QA helper: opens a fresh demo and screenshots every screen at the given widths.
// Usage: node scripts/qa-shots.mjs <outDir> [baseUrl]
import { chromium } from "@playwright/test";
const out = process.argv[2];
const base = process.argv[3] ?? "http://localhost:8788";
const browser = await chromium.launch();
const errors = [];
for (const [label, width, height] of [["desktop", 1440, 1000], ["phone", 390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height }, timezoneId: "Asia/Kathmandu" });
  page.on("pageerror", (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${label} console: ${m.text()}`));
  await page.goto(`${base}/steady/demo`);
  await page.waitForURL("**/today", { timeout: 30000 });
  for (const path of ["/today", "/habits", "/habits?view=weekly", "/habits?view=monthly", "/tasks", "/goals", "/insights", "/settings"]) {
    await page.goto(base + "/steady" + path);
    await page.waitForLoadState("load");
    await page.waitForTimeout(900);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (scroll) errors.push(`${label} ${path}: horizontal page scroll`);
    await page.screenshot({ path: `${out}/${label}${path.replace(/[/?=]/g, "_")}.png`, fullPage: label === "desktop" });
  }
  await page.close();
}
for (const path of ["/", "/login", "/signup"]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base + "/steady" + path);
  await page.waitForLoadState("load");
  await page.screenshot({ path: `${out}/public${path.replace(/\//g, "_")}.png` });
  await page.close();
}
await browser.close();
console.log(errors.length ? errors.join("\n") : "no errors");
