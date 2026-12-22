import { defineConfig, devices } from "@playwright/test";
import { urls } from "./harness/config";

const inCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: ".",
  outputDir: "../test-results/journeys",
  fullyParallel: true,
  forbidOnly: inCi,
  // No retries: a journey that passes only sometimes is a finding.
  retries: 0,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: inCi ? [["list"], ["github"]] : "list",
  use: {
    baseURL: urls.console,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "pnpm exec tsx journeys/harness/stack.ts",
    cwd: "..",
    url: `${urls.control}/outbound`,
    reuseExistingServer: !inCi,
    timeout: 90_000,
    stdout: "pipe",
  },
});
