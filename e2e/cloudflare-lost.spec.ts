import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  connection,
  DATABASE_ID,
  expectAccessible,
  failure,
  problem,
  serve,
  SIGN_IN_URL,
  signIn,
} from "./cloudflare-api";

const COMMAND = `npx cf@latest d1 undelete ${DATABASE_ID}`;
const lost = {
  state: "DATABASE_LOST",
  problem: problem("CLOUDFLARE_DATABASE_LOST"),
} as const;

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
});

test("a lost database can be restored before starting empty", async ({
  page,
}) => {
  await serve(page, "GET", "", answerWith(lost));
  const leave = await serve(page, "POST", "/sign-in", {
    json: { url: SIGN_IN_URL },
  });
  await page.goto("/settings");
  const card = cardOf(page);
  await expect(card).toContainText("deleted or emptied in Cloudflare");
  await expect(card.getByText(COMMAND)).toBeVisible();
  await expect(card).toContainText("Restore it with Time Travel");
  await expectAccessible(page, CARD);
  await card.getByRole("button", { name: "Copy the command" }).click();
  await expect(card.getByText("Copied to clipboard")).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    COMMAND,
  );
  const names = await card.getByRole("button").allTextContents();
  expect(names.filter(Boolean)).toEqual([
    "Connect Cloudflare again",
    "Check again",
    "Disconnect",
    "Start empty",
  ]);

  await card.getByRole("button", { name: "Start empty" }).click();
  const dialog = page.getByRole("dialog", { name: "Give up the lost" });
  await expect(dialog).toContainText("restore a deleted database");
  await expect(dialog).toContainText("for good, also if you restore");
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await card.getByRole("button", { name: "Connect Cloudflare again" }).click();
  await page.getByRole("button", { name: "Continue to Cloudflare" }).click();
  await expect.poll(() => leave.sent).toHaveLength(1);
});

test("a check finds a database that was restored in place", async ({
  page,
}) => {
  const check = await serve(page, "GET", "", answerWith(lost));
  const recheck = await serve(page, "POST", "/recheck", answerWith());
  await page.goto("/settings");
  const button = cardOf(page).getByRole("button", { name: "Check again" });
  await expect(button).toBeVisible();
  check.answer = answerWith();
  await button.click();
  await expect(cardOf(page)).toContainText("Your new worlds are stored");
  expect(recheck.sent).toHaveLength(1);
});

for (const state of ["CONNECTED", "DISCONNECTED"] as const) {
  test(`the database ID can be copied when ${state}`, async ({ page }) => {
    await serve(page, "GET", "", answerWith({ state }));
    await page.goto("/settings");
    const card = cardOf(page);
    await expect(card.getByText(DATABASE_ID)).toBeVisible();
    await expect(card.getByText("undelete")).toHaveCount(0);
    await card.getByRole("button", { name: "Copy the database ID" }).click();
    await expect(card.getByText("Copied to clipboard")).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      DATABASE_ID,
    );
    await expectAccessible(page, CARD);
  });
}

test("starting empty asks for a new look first", async ({ page }) => {
  await serve(page, "GET", "", answerWith(lost));
  const old = failure(409, "CLOUDFLARE_LOOK_NEEDED");
  await serve(page, "POST", "/start-empty", old);
  const leave = await serve(page, "POST", "/sign-in", {
    json: { url: SIGN_IN_URL },
  });
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Start empty" }).click();
  const dialog = page.getByRole("dialog", { name: "Give up the lost" });
  await dialog.getByRole("button", { name: "Give up the worlds" }).click();
  await expect(dialog.getByRole("alert")).toContainText("within 15 minutes");
  await expectAccessible(page, "dialog[open]");
  await dialog
    .getByRole("button", { name: "Connect Cloudflare again" })
    .click();
  await expect.poll(() => leave.sent).toHaveLength(1);
});

for (const databaseRestored of [true, false]) {
  test(`a sign-in says whether the old database is back: ${databaseRestored}`, async ({
    page,
  }) => {
    await serve(page, "GET", "", answerWith());
    await serve(page, "POST", "/finish", {
      json: { ...answerWith().json, databaseRestored },
    });
    await page.goto("/cloudflare/callback?state=e2e-state&code=e2e-code");
    const main = page.getByRole("main");
    await expect(main).toContainText("Your Cloudflare account is connected");
    await expect(main.getByText("found your old database")).toHaveCount(
      databaseRestored ? 1 : 0,
    );
  });
}

for (const code of [
  "CLOUDFLARE_DATABASE_UNCLEAR",
  "CLOUDFLARE_TOO_MANY_DATABASES",
]) {
  test(`${code} shows the names from the API`, async ({ page }) => {
    const message = "Delete the copies (wazoo-a, wazoo-b).";
    const found = { code, message };
    await serve(page, "GET", "", answerWith({ ...lost, problem: found }));
    await serve(page, "POST", "/finish", {
      status: 409,
      json: { error: found },
    });
    await page.goto("/cloudflare/callback?state=e2e-state&code=e2e-code");
    const main = page.getByRole("main");
    await expect(main.getByRole("alert")).toHaveText(message);
    await expect(
      main.getByRole("button", { name: "Sign in to Cloudflare again" }),
    ).toBeVisible();

    await page.goto("/settings");
    await expect(cardOf(page).getByRole("alert")).toHaveText(message);
    await expect(
      cardOf(page).getByRole("button", { name: "Connect Cloudflare again" }),
    ).toBeVisible();
  });
}

test("databases that Wazoo doesn't use are named", async ({ page }) => {
  const { resources } = connection();
  if (!resources) throw new Error("the stand-in has no resources");
  const unusedDatabaseNames = ["wazoo-unused"];
  const changes = { resources: { ...resources, unusedDatabaseNames } };
  await serve(page, "GET", "", answerWith(changes));
  await page.goto("/settings");
  await expect(cardOf(page)).toContainText("You can delete them in Cloudflare");
  await expect(cardOf(page).getByText("wazoo-unused").first()).toBeVisible();
  await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "D1 database: wazoo-unused",
  );
});

test("without an ID there is no command", async ({ page }) => {
  const { resources } = connection();
  if (!resources) throw new Error("the stand-in has no resources");
  await serve(
    page,
    "GET",
    "",
    answerWith({ ...lost, resources: { ...resources, databaseId: undefined } }),
  );
  await page.goto("/settings");
  await expect(cardOf(page)).toContainText("within 7 days");
  await expect(cardOf(page).getByText("undelete")).toHaveCount(0);
  await expect(cardOf(page).getByText("D1 database ID")).toHaveCount(0);
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("a lost database says how to restore it", async ({ page }) => {
    await serve(page, "GET", "", answerWith(lost));
    await page.goto("/settings");
    const card = cardOf(page);
    await expect(card).toContainText("en un plazo de 7 días");
    await expect(card.getByText(COMMAND)).toBeVisible();
    await expect(card).toContainText("Restáurala con Time Travel");
    await expect(
      card.getByRole("button", { name: "Volver a conectar Cloudflare" }),
    ).toBeVisible();
    await card.getByRole("button", { name: "Empezar de cero" }).click();
    await expect(page.getByRole("dialog")).toContainText("para siempre");
  });
});
