import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  connection,
  expectAccessible,
  failure,
  problem,
  serve,
  signIn,
} from "./cloudflare-api";

const world = (id: string, storageLocation?: string) => ({
  id,
  displayName: `World ${id}`,
  state: "ACTIVE",
  region: "wnam",
  backend: "d1",
  storageLocation,
});

test.beforeEach(({ page }) => signIn(page));

test("disconnecting says what stays, and asks first", async ({ page }) => {
  const check = await serve(page, "GET", "", answerWith());
  const removal = await serve(
    page,
    "DELETE",
    "",
    answerWith({ state: "DISCONNECTED" }),
  );
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
  const dialog = page.getByRole("dialog", { name: "Disconnect Cloudflare?" });
  await expect(dialog).toContainText("connect the same account");
  await expect(dialog).toContainText("D1 database: wazoo-worlds");
  await expectAccessible(page, "dialog[open]");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(removal.sent).toHaveLength(0);

  await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
  check.answer = answerWith({ state: "DISCONNECTED" });
  await dialog.getByRole("button", { name: "Disconnect" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    cardOf(page).getByRole("button", { name: "Connect again" }),
  ).toBeVisible();
  // The API does not say whether the database was lost before.
  await expect(cardOf(page)).toContainText("restore it in Cloudflare first");
  expect(removal.sent).toHaveLength(1);
});

test("a failed attempt to connect again can be ended", async ({ page }) => {
  const failed = {
    state: "DISCONNECTED",
    problem: problem("CLOUDFLARE_SETUP_INTERRUPTED"),
  } as const;
  const check = await serve(page, "GET", "", answerWith(failed));
  const ended = answerWith({ state: "DISCONNECTED" });
  const removal = await serve(page, "DELETE", "", ended);
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
  check.answer = ended;
  const dialog = page.getByRole("dialog", { name: "Disconnect Cloudflare?" });
  await dialog.getByRole("button", { name: "Disconnect" }).click();
  await expect(dialog).toBeHidden();
  await expect(cardOf(page).getByRole("alert")).toHaveCount(0);
  await expect(
    cardOf(page).getByRole("button", { name: "Disconnect" }),
  ).toHaveCount(0);
  expect(removal.sent).toHaveLength(1);
});

const lost = {
  state: "DATABASE_LOST",
  problem: problem("CLOUDFLARE_DATABASE_LOST"),
} as const;

test("disconnecting says how to get lost worlds back", async ({ page }) => {
  await serve(page, "GET", "", answerWith(lost));
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
  const dialog = page.getByRole("dialog", { name: "Disconnect Cloudflare?" });
  await expect(dialog).toContainText(
    "restore the database in Cloudflare first",
  );
  await expect(dialog.getByRole("listitem")).toHaveText([
    "D1 database: wazoo-worlds, if it was not deleted",
    /^An empty D1 database whose name starts with wazoo-/,
    "Worker: wazoo-gateway",
    "Vectorize index: wazoo-vectors",
  ]);
  await expectAccessible(page, "dialog[open]");
});

// `worldCount` and the list come from two services, so they can differ. The
// API needs `worldCount` back as `lostWorlds`.
for (const [name, other, text] of [
  [
    "counts unlisted worlds apart",
    world("mine", "WAZOO"),
    "Not in your list of worlds: 2",
  ],
  ["says when names are missing", world("old"), "can't show the names"],
] as const) {
  test(`starting empty ${name}`, async ({ page }) => {
    await page.route(/\/v1\/worlds\/?$/, (route) =>
      route.fulfill({ json: { worlds: [world("one", "CLOUDFLARE"), other] } }),
    );
    await serve(page, "GET", "", answerWith({ ...lost, worldCount: 3 }));
    const start = await serve(page, "POST", "/start-empty", answerWith());
    await page.goto("/settings");
    await cardOf(page).getByRole("button", { name: "Start empty" }).click();
    const dialog = page.getByRole("dialog", { name: "Give up the lost" });
    await expect(dialog).toContainText("Worlds to give up: 3");
    await expect(dialog.getByRole("listitem")).toHaveText(["World one"]);
    await expect(dialog).toContainText(text);
    await expect(dialog.getByText(/list of worlds: 2|can't show/)).toHaveCount(
      1,
    );
    await dialog.getByRole("button", { name: "Give up the worlds" }).click();
    await expect.poll(() => start.sent).toEqual([{ lostWorlds: 3 }]);
  });
}

test("starting empty names the worlds, and asks again when they change", async ({
  page,
}) => {
  const worlds = [world("one", "CLOUDFLARE"), world("mine", "WAZOO")];
  await page.route(/\/v1\/worlds\/?$/, (route) =>
    route.fulfill({ json: { worlds } }),
  );
  const check = await serve(
    page,
    "GET",
    "",
    answerWith({ ...lost, worldCount: 1 }),
  );
  const start = await serve(
    page,
    "POST",
    "/start-empty",
    failure(409, "CLOUDFLARE_LOST_WORLDS_CHANGED"),
  );
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Start empty" }).click();
  const dialog = page.getByRole("dialog", { name: "Give up the lost worlds?" });
  await expect(dialog.getByRole("listitem")).toHaveText(["World one"]);
  await expectAccessible(page, "dialog[open]");

  worlds.push(world("two", "CLOUDFLARE"));
  check.answer = answerWith({ ...lost, worldCount: 2 });
  const confirm = dialog.getByRole("button", { name: "Give up the worlds" });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("has changed");
  await expect(dialog.getByRole("listitem")).toHaveCount(2);

  start.answer = answerWith({ worldCount: 0 });
  check.answer = start.answer;
  await confirm.click();
  await expect(cardOf(page)).toContainText("Your new worlds are stored");
  expect(start.sent).toEqual([{ lostWorlds: 1 }, { lostWorlds: 2 }]);
});

test("lost worlds that Wazoo still removes are only a note", async ({
  page,
}) => {
  const code = "CLOUDFLARE_START_EMPTY_UNFINISHED";
  await serve(page, "GET", "", answerWith({ problem: problem(code) }));
  await page.goto("/settings");
  await expect(cardOf(page)).toContainText("Wazoo removes them by itself");
  await expect(cardOf(page).getByRole("alert")).toHaveCount(0);
  await expect(
    cardOf(page).getByRole("button", { name: "Update" }),
  ).toHaveCount(0);

  await page.goto("/cloudflare/callback");
  const main = page.getByRole("main");
  await expect(main).toContainText("a working Cloudflare connection");
  await expect(main.getByRole("alert")).toHaveCount(0);
});

test("deleting the account says what stays in Cloudflare", async ({ page }) => {
  await page.route("**/api/auth/deletion**", (route) =>
    route.fulfill({
      json: {
        deletion: { uid: "d", expiresAt: "2026-12-24T00:00:00Z" },
        confirmationToken: "e2e",
        message: "Confirm the deletion.",
        cloudflareConnection: connection({
          ...lost,
          earlierAccounts: [
            {
              accountId: "b".repeat(32),
              accountName: "Old account",
              resources: {
                databaseName: "wazoo-worlds",
                workerNames: [],
                indexName: null,
              },
            },
          ],
        }),
      },
    }),
  );
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Worker: wazoo-gateway")).toBeVisible();
  await expect(
    page.getByText("wazoo-worlds, if it was not deleted (Ada's account)"),
  ).toBeVisible();
  await expect(page.getByText("starts with wazoo-, if Wazoo")).toBeVisible();
  await expect(
    page.getByText("D1 database: wazoo-worlds (Old account)"),
  ).toBeVisible();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("disconnecting is translated", async ({ page }) => {
    await serve(page, "GET", "", answerWith());
    await page.goto("/settings");
    await cardOf(page).getByRole("button", { name: "Desconectar" }).click();
    await expect(
      page.getByRole("dialog", { name: "¿Desconectar Cloudflare?" }),
    ).toContainText("Wazoo elimina su clave");
  });
});

test.describe("an update that is not finished", () => {
  const updating = answerWith({
    updateAvailable: true,
    problem: problem("CLOUDFLARE_WORKER_UPDATING"),
  });

  test("is finished with a check, without a sign-in", async ({ page }) => {
    const card = cardOf(page);
    const check = await serve(page, "GET", "", updating);
    const recheck = await serve(page, "POST", "/recheck", updating);
    await page.goto("/settings");
    await expect(card.getByRole("alert")).toContainText("Your worlds work");
    // For when it never finishes by itself.
    await expect(card.getByRole("button", { name: "Update" })).toBeVisible();
    await expectAccessible(page, CARD);

    const again = card.getByRole("button", { name: "Check again" });
    const reads = check.sent.length;
    await again.click();
    // The page reads the connection again after the check.
    await expect.poll(() => check.sent.length).toBeGreaterThan(reads);
    expect(recheck.sent).toHaveLength(1);
    await expect(card.getByRole("alert")).toContainText("Your worlds work");

    recheck.answer = answerWith();
    check.answer = answerWith();
    await again.click();
    await expect(card.getByRole("alert")).toHaveCount(0);
    await expect(card.getByRole("button", { name: "Update" })).toHaveCount(0);
  });

  test.describe("in Spanish", () => {
    test.use({ locale: "es" });
    test("is translated", async ({ page }) => {
      await serve(page, "GET", "", updating);
      await page.goto("/settings");
      await expect(cardOf(page).getByRole("alert")).toContainText(
        "Tus mundos funcionan",
      );
    });
  });
});
