import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

const SCREENS = ["/today", "/habits", "/habits?view=weekly", "/habits?view=monthly", "/tasks", "/goals", "/insights", "/settings"];
const serious = (r: Awaited<ReturnType<AxeBuilder["analyze"]>>, path: string) =>
  r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${path}: ${v.id} ${v.nodes[0]?.target}`);

test("no serious or critical axe violations on any screen", async ({ page }) => {
  for (const path of ["", "/login", "/signup", "/recover", "/privacy"]) {
    await page.goto("/steady" + path);
    expect(serious(await new AxeBuilder({ page }).analyze(), path)).toEqual([]);
  }
  await startDemo(page);
  for (const path of SCREENS) {
    await page.goto("/steady" + path);
    await page.waitForTimeout(1200);
    expect(serious(await new AxeBuilder({ page }).analyze(), path)).toEqual([]);
  }
});

test("mobile smoke: tab bar and no horizontal page scroll at 360px", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 }, timezoneId: "Asia/Kathmandu" });
  await startDemo(page);
  for (const path of SCREENS) {
    await page.goto("/steady" + path);
    await page.waitForTimeout(800);
    await expect(page.getByRole("navigation", { name: "Main" }).last()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
});
