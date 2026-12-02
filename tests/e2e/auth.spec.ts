import { expect, test } from "@playwright/test";
import { PASSWORD, signUp, uniq } from "./helpers";

test("sign up, save key, onboard, check a habit, streak 1, undo", async ({ page }) => {
  await signUp(page, { onboarding: "finish" });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Pick a few starter habits")).toBeVisible();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await dialog.getByRole("button", { name: "Finish" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: /Read 10 pages: mark done/ }).click();
  await expect(page.getByRole("button", { name: /Read 10 pages: checked/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Read 10 pages" }).getByText("1d")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /Read 10 pages: mark done/ })).toBeVisible();
});

test("signed-out visits redirect to login and return after login", async ({ page, context }) => {
  const { username } = await signUp(page);
  await page.goto("/steady/settings");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.waitForURL("**/login");
  await page.goto("/steady/insights");
  await expect(page).toHaveURL(/\/login\?next=%2Fsteady%2Finsights/);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/insights");
  expect((await context.cookies()).some((c) => c.name === "steady_session" && c.httpOnly && c.path === "/steady")).toBe(true);
});

test("generic error and lockout after 5 failures", async ({ page }) => {
  const { username } = await signUp(page);
  await page.context().clearCookies();
  await page.goto("/steady/login");
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("form [role=alert]")).toHaveText("Incorrect username or password.");
  }
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("Too many attempts");
  await page.getByLabel("Username").fill(uniq("ghost"));
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("form [role=alert]")).toHaveText("Incorrect username or password.");
});

test("recover with the recovery key", async ({ page }) => {
  const { username, key } = await signUp(page);
  await page.context().clearCookies();
  await page.goto("/steady/recover");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Recovery key").fill(key);
  await page.getByLabel("New password").fill("amber-meadow-violin-73");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByLabel("Your recovery key")).toBeVisible();
  expect((await page.getByLabel("Your recovery key").textContent())!.trim()).not.toBe(key);
});
