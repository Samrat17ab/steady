import { expect, type Page } from "@playwright/test";

export const uniq = (p = "u") => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
export const PASSWORD = "quiet-harbor-lantern-58";

/** Create an account through the UI and land on Today (onboarding skipped unless asked). */
export async function signUp(page: Page, opts: { onboarding?: "skip" | "finish" } = {}) {
  const username = uniq();
  await page.goto("/steady/signup");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  const key = (await page.getByLabel("Your recovery key").textContent())!.trim();
  await page.getByLabel("I've saved my recovery key").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/today");
  if (opts.onboarding !== "finish") {
    await page.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  return { username, key };
}

export async function startDemo(page: Page) {
  await page.goto("/steady/demo");
  await page.waitForURL("**/today", { timeout: 30_000 });
  await expect(page.getByText("You're in a demo.")).toBeVisible();
}
