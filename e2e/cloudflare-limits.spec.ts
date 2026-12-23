import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  expectAccessible,
  failure,
  problem,
  serve,
  signIn,
} from "./cloudflare-api";

test.beforeEach(({ page }) => signIn(page));

for (const [code, text] of [
  ["CLOUDFLARE_DAILY_LIMIT", "Wait until 00:00 UTC"],
  ["CLOUDFLARE_ROWS_READ_LIMIT", "resets at 00:00 UTC"],
  ["CLOUDFLARE_ROWS_WRITTEN_LIMIT", "resets at 00:00 UTC"],
  ["CLOUDFLARE_DATABASE_FULL", "Delete facts that you don't need"],
  ["CLOUDFLARE_STORAGE_FULL", "Don't delete the Wazoo database"],
  ["CLOUDFLARE_DATABASE_MISMATCH", "Restore its newest state"],
  ["CLOUDFLARE_CHECK_FAILED", "could not check the connection"],
  ["CLOUDFLARE_SOMETHING_NEW", "Something went wrong"],
] as const) {
  test(`${code} offers a check and no sign-in`, async ({ page }) => {
    const card = cardOf(page);
    const check = await serve(page, "GET", "", answerWith());
    for (const state of ["UNREACHABLE", "SETUP_FAILED", "CONNECTED"] as const) {
      const updateAvailable = state === "CONNECTED";
      const changes = { state, updateAvailable, problem: problem(code) };
      check.answer = answerWith(changes);
      await page.goto("/settings");
      await expect(card.getByRole("alert")).toContainText(text);
      await expect(
        card.getByRole("button", { name: "Check again" }),
      ).toBeVisible();
      await expect(
        card.getByRole("button", { name: /Sign in|Continue|Update/ }),
      ).toHaveCount(0);
    }
    await expectAccessible(page, CARD);
  });
}

test("an old key is shown, but no sign-in before the limit is over", async ({
  page,
}) => {
  const card = cardOf(page);
  const oldWorkers = ["wazoo-gateway-old"];
  const limit = problem("CLOUDFLARE_ROWS_READ_LIMIT");
  const answer = answerWith({ oldWorkers, problem: limit });
  const check = await serve(page, "GET", "", answer);
  await page.goto("/settings");
  await expect(card).toContainText("wazoo-gateway-old");
  await expect(card.getByText(/Sign in/)).toHaveCount(0);
  check.answer = answerWith({ oldWorkers });
  await page.reload();
  await expect(card).toContainText("Sign in to Cloudflare again to finish");
  await expect(card.getByRole("button", { name: "Sign in" })).toBeVisible();
});

const stopped = answerWith({
  state: "SETUP_FAILED",
  problem: problem("CLOUDFLARE_ROWS_WRITTEN_LIMIT"),
});

test("a setup that a limit stopped goes on without a sign-in", async ({
  page,
}) => {
  const check = await serve(page, "GET", "", stopped);
  const recheck = await serve(page, "POST", "/recheck", answerWith());
  await page.goto("/settings");
  const button = cardOf(page).getByRole("button", { name: "Check again" });
  await expect(button).toBeVisible();
  check.answer = answerWith();
  await button.click();
  await expect(cardOf(page)).toContainText("Your new worlds are stored");
  expect(recheck.sent).toHaveLength(1);
});

test("a sign-in is offered when the API asks for one", async ({ page }) => {
  await serve(page, "GET", "", stopped);
  const needed = failure(409, "CLOUDFLARE_SIGN_IN_NEEDED");
  await serve(page, "POST", "/recheck", needed);
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Check again" }).click();
  await expect(
    cardOf(page).getByRole("button", { name: "Sign in to Cloudflare again" }),
  ).toBeVisible();
});

test("starting empty at a limit shows the limit, then the lost database again", async ({
  page,
}) => {
  const card = cardOf(page);
  const code = "CLOUDFLARE_ROWS_WRITTEN_LIMIT";
  const lost = answerWith({
    state: "DATABASE_LOST",
    problem: problem("CLOUDFLARE_DATABASE_LOST"),
  });
  const check = await serve(page, "GET", "", lost);
  const start = await serve(page, "POST", "/start-empty", failure(502, code));
  await page.goto("/settings");
  await card.getByRole("button", { name: "Start empty" }).click();
  check.answer = answerWith({ state: "UNREACHABLE", problem: problem(code) });
  const dialog = page.getByRole("dialog", { name: "Give up the lost" });
  await dialog.getByRole("button", { name: "Give up the worlds" }).click();
  await expect(card.getByRole("alert")).toContainText("write no more rows");
  await expect(card).toContainText("can't reach your worlds");
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Start empty" })).toHaveCount(
    0,
  );
  expect(start.sent).toHaveLength(1);

  check.answer = lost;
  await card.getByRole("button", { name: "Check again" }).click();
  await expect(card).toContainText("Wazoo has no copy");
  await expect(card.getByRole("button", { name: "Start empty" })).toBeVisible();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  for (const [code, text] of [
    ["CLOUDFLARE_ROWS_READ_LIMIT", "leer más filas"],
    ["CLOUDFLARE_ROWS_WRITTEN_LIMIT", "escribir más filas"],
    ["CLOUDFLARE_DATABASE_FULL", "límite de tamaño"],
    ["CLOUDFLARE_STORAGE_FULL", "más almacenamiento de D1"],
    ["CLOUDFLARE_DATABASE_MISMATCH", "una copia antigua"],
    ["CLOUDFLARE_CHECK_FAILED", "no pudo comprobar"],
  ] as const) {
    test(`${code} is translated`, async ({ page }) => {
      const changes = { state: "UNREACHABLE", problem: problem(code) } as const;
      await serve(page, "GET", "", answerWith(changes));
      await page.goto("/settings");
      await expect(cardOf(page)).toContainText(text);
    });
  }
});
