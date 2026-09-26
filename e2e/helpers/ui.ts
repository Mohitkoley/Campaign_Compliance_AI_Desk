import { expect, type Page } from "@playwright/test";

import type { E2eAccount } from "./state";

export async function signIn(page: Page, account: E2eAccount) {
  await page.goto("/login");
  if (new URL(page.url()).pathname === "/dashboard") return;

  await page.getByPlaceholder("Email").first().fill(account.email);
  await page.getByPlaceholder("Password").first().fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function signUp(page: Page, account: E2eAccount) {
  await page.goto("/login");
  await page.getByPlaceholder("Full name").fill(account.fullName);
  await page.getByPlaceholder("Email").last().fill(account.email);
  await page.getByPlaceholder("Password").last().fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();

  // A new account starts on the welcome screen with no workspace.
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByPlaceholder("e.g. Pune district campaign cell").fill(`${account.fullName} workspace`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/team\?welcome=1$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function expectHeading(page: Page, name: string | RegExp) {
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

export function uniqueName(prefix: string, runId: string) {
  return `${prefix} ${runId} ${Math.random().toString(36).slice(2, 7)}`;
}
