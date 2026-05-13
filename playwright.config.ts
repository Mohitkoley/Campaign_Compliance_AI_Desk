import { defineConfig, devices } from "@playwright/test";

import {
  assertSafeE2eSupabaseTarget,
  ensureE2eDefaults,
  forceDeterministicAiForE2e,
  loadE2eEnv,
} from "./e2e/helpers/env";
import { userStorageStatePath } from "./e2e/helpers/state";

loadE2eEnv();
ensureE2eDefaults();
forceDeterministicAiForE2e();
assertSafeE2eSupabaseTarget();

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const webServerCommand =
  process.env.E2E_WEB_SERVER_COMMAND ??
  "PATH=/opt/homebrew/bin:/usr/local/bin:$PATH npm run dev -- --hostname 127.0.0.1 --port 3100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  globalSetup: "./e2e/global-setup.ts",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["json", { outputFile: "test-results/e2e-results.json" }],
    ["junit", { outputFile: "test-results/e2e-junit.xml" }],
  ],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: webServerCommand,
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      ...process.env,
      APP_ENV: process.env.APP_ENV ?? "development",
    },
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "chromium",
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: userStorageStatePath,
      },
    },
  ],
});
