import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  expectAccessible,
  failure,
  serve,
  signIn,
} from "./cloudflare-api";

test.beforeEach(({ page }) => signIn(page));

for (const [name, answer] of [
  ["503 until the feature is live", failure(503, "CLOUDFLARE_NOT_AVAILABLE")],
  ["404 from an API without it", failure(404, "NOT_FOUND")],
  ["an answer without a connection", { json: {} }],
] as const) {
  test(`the card is hidden: ${name}`, async ({ page }) => {
    const checks = await serve(page, "GET", "", answer);
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "API Status" }),
    ).toBeVisible();
    await expect.poll(() => checks.sent.length).toBeGreaterThan(0);
    await expect(cardOf(page)).toHaveCount(0);
    await expect(page.getByText(/Cloudflare/)).toHaveCount(0);
  });
}

test("a failed check says so, and can be repeated", async ({ page }) => {
  const check = await serve(
    page,
    "GET",
    "",
    failure(502, "WORLDS_UNAVAILABLE"),
  );
  await page.goto("/settings");
  await expect(cardOf(page).getByRole("alert")).toContainText(
    "can't check your worlds",
  );
  check.answer = answerWith();
  await cardOf(page).getByRole("button", { name: "Check again" }).click();
  await expect(
    cardOf(page).getByText("wazoo-worlds", { exact: true }),
  ).toBeVisible();
});

test("a running setup is followed until it is done", async ({ page }) => {
  await page.clock.install();
  const check = await serve(
    page,
    "GET",
    "",
    answerWith({ state: "SETTING_UP" }),
  );
  await page.goto("/settings");
  await expect(cardOf(page).getByRole("status")).toContainText(
    "can take over a minute",
  );
  await expectAccessible(page, CARD);
  check.answer = failure(502, "WORLDS_UNAVAILABLE");
  const checks = check.sent.length;
  await page.clock.runFor(5000);
  await expect.poll(() => check.sent.length).toBeGreaterThan(checks);
  await expect(
    cardOf(page).getByText("Setting up", { exact: true }),
  ).toBeVisible();
  check.answer = answerWith();
  await page.clock.runFor(5000);
  await expect(
    cardOf(page).getByText("Connected", { exact: true }),
  ).toBeVisible();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("the card is translated", async ({ page }) => {
    await serve(page, "GET", "", answerWith());
    await page.goto("/settings");
    await expect(cardOf(page)).toContainText("Mundos guardados allí");
  });
});
