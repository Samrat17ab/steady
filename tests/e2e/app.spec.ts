import { expect, test } from "@playwright/test";
import { PASSWORD, signUp, startDemo } from "./helpers";

test("demo: seeded data, insights scrubbing, correlations, share image", async ({ page, request }) => {
  await startDemo(page);
  await expect(page.getByRole("listitem").filter({ hasText: "No social media" }).first()).toBeVisible();
  await page.goto("/steady/insights");
  await expect(page.getByText(/On days you do/).first()).toBeVisible();
  const chart = page.locator(".recharts-surface").first();
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await expect(page.locator(".recharts-tooltip-wrapper").getByText(/%|—/)).toBeVisible();
  const png = await page.request.get("/steady/api/share/heatmap?format=square");
  expect(png.status()).toBe(200);
  expect(png.headers()["content-type"]).toBe("image/png");
  expect((await request.get("/steady/api/share/heatmap")).status()).toBe(401);
});

test("habits: backfill a past day, minimum by keyboard, done via the cell menu", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "New habit", exact: true }).click();
  await page.getByLabel("Name").fill("Stretch");
  await page.getByLabel("Minimum version (optional)").fill("One stretch");
  const start = new Date(Date.now() - 5 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" });
  await page.getByLabel("Start date").fill(start);
  await page.getByRole("button", { name: "Add habit" }).click();
  await page.goto("/steady/habits");
  const empty = page.getByRole("button", { name: /^Stretch, .*, not done$/ });
  await expect(empty.first()).toBeVisible();
  const before = await empty.count();
  await empty.first().click();
  await expect(page.getByRole("button", { name: /^Stretch, .*, done$/ })).toHaveCount(1);
  await empty.last().focus();
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: /^Stretch, .*, minimum$/ })).toHaveCount(1);
  await page.getByRole("button", { name: /^Stretch, .*, minimum$/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Stretch, .*, done$/ })).toHaveCount(2);
  expect(before).toBeGreaterThan(1);
});

test("tasks: add, complete, edit, move to tomorrow, copy yesterday", async ({ page }) => {
  await signUp(page);
  await page.goto("/steady/tasks");
  const todayCard = page.locator("section.border-accent");
  const add = todayCard.getByPlaceholder("Add task");
  await add.fill("Write report");
  await add.press("Enter");
  await add.fill("Call mum");
  await add.press("Enter");
  await todayCard.getByRole("checkbox", { name: "Write report" }).click();
  await expect(todayCard.getByRole("checkbox", { name: "Write report" })).toHaveAttribute("aria-checked", "true");
  await todayCard.getByRole("button", { name: "Call mum", exact: true }).click();
  await todayCard.getByLabel("Task title").fill("Call mum tonight");
  await todayCard.getByLabel("Task title").press("Enter");
  await expect(todayCard.getByRole("button", { name: "Call mum tonight", exact: true })).toBeVisible();
  await todayCard.getByRole("listitem").filter({ hasText: "Call mum tonight" }).hover();
  await todayCard.getByRole("button", { name: "Options for Call mum tonight" }).click();
  await page.getByRole("menuitem", { name: "Move to tomorrow" }).click();
  await expect(todayCard.getByText("Call mum tonight")).toHaveCount(0);
  const tomorrow = todayCard.locator("xpath=following-sibling::section[1]");
  if (await tomorrow.count()) {
    await expect(tomorrow.getByText("Call mum tonight")).toBeVisible();
    const dayAfter = tomorrow.locator("xpath=following-sibling::section[1]");
    if (await dayAfter.count()) {
      await dayAfter.getByRole("button", { name: "Copy yesterday's list" }).click();
      await expect(dayAfter.getByText("Call mum tonight")).toBeVisible();
    }
  }
});

test("tasks: drag a task to another day's card", async ({ page }) => {
  await signUp(page);
  await page.goto("/steady/tasks");
  const todayCard = page.locator("section.border-accent");
  const target = todayCard.locator("xpath=following-sibling::section[1]");
  await expect(todayCard).toBeVisible();
  test.skip((await target.count()) === 0, "today is the last day of the week");
  await todayCard.getByPlaceholder("Add task").fill("Drag me");
  await todayCard.getByPlaceholder("Add task").press("Enter");
  const row = todayCard.getByRole("listitem").filter({ hasText: "Drag me" });
  await expect(row.getByRole("button", { name: "Reorder Drag me" })).toBeAttached();
  await row.hover();
  const handle = (await row.getByRole("button", { name: "Reorder Drag me" }).boundingBox())!;
  const drop = (await target.getByPlaceholder("Add task").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 20, handle.y + 10, { steps: 5 });
  await page.mouse.move(drop.x + drop.width / 2, drop.y + drop.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect(target.getByText("Drag me")).toBeVisible();
  await expect(todayCard.getByText("Drag me")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("section.border-accent").locator("xpath=following-sibling::section[1]").getByText("Drag me")).toBeVisible();
});

test("goals: create with steps, complete steps, progress updates", async ({ page }) => {
  await signUp(page);
  await page.goto("/steady/goals");
  await page.getByRole("button", { name: "New goal" }).first().click();
  await page.getByLabel("Title").fill("Learn Spanish");
  for (const s of ["Book a class", "Finish level 1"]) {
    await page.getByLabel("New step").fill(s);
    await page.getByLabel("New step").press("Enter");
  }
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.getByRole("link", { name: /Learn Spanish/ }).click();
  await page.getByRole("checkbox", { name: "Book a class" }).click();
  await expect(page.getByRole("img", { name: "50% complete" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Finish level 1" }).click();
  await expect(page.getByText("All steps done. Mark goal complete?")).toBeVisible();
});

test("settings: change timezone, export JSON, delete account", async ({ page }) => {
  const { username } = await signUp(page);
  await page.goto("/steady/settings");
  await page.getByLabel("Timezone").fill("America/Los_Angeles");
  await page.getByLabel("Timezone").locator("xpath=ancestor::form").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const res = await page.request.get("/steady/api/v1/export?format=json");
  expect(res.status()).toBe(200);
  expect((await res.json()).user.timezone).toBe("America/Los_Angeles");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Current password").fill(PASSWORD);
  await dialog.getByLabel(/Type your username/).fill(username);
  await dialog.getByRole("button", { name: "Delete everything" }).click();
  await page.waitForURL((u) => u.pathname.replace(/\/$/, "") === "/steady");
});
