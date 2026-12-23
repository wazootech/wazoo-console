import { expect, test } from "@playwright/test";
import {
  answerWith,
  CARD,
  cardOf,
  expectAccessible,
  failure,
  problem,
  serve,
  SIGN_IN_URL,
  signIn,
} from "./cloudflare-api";

test.beforeEach(({ page }) => signIn(page));

test("connecting explains itself, then leaves for Cloudflare", async ({
  page,
}) => {
  await serve(page, "GET", "", answerWith({ state: "NOT_CONNECTED" }));
  const signIns = await serve(page, "POST", "/sign-in", {
    json: { url: SIGN_IN_URL, expireTime: "2026-12-24T00:00:00Z" },
  });
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Connect" }).focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", {
    name: "Before you go to Cloudflare",
  });
  await expect(dialog).toContainText("A D1 database for your worlds");
  await expect(dialog).toContainText("access to every Worker");
  await expect(dialog).toContainText("Cloudflare may charge you");
  await expectAccessible(page, "dialog[open]");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(signIns.sent).toHaveLength(0);

  await cardOf(page).getByRole("button", { name: "Connect" }).click();
  await dialog.getByRole("button", { name: "Continue to Cloudflare" }).click();
  await page.waitForURL(SIGN_IN_URL);
  expect(signIns.sent).toEqual([{ replaceKey: false }]);
});

test("a changed database is checked again, or needs a sign-in", async ({
  page,
}) => {
  const check = await serve(
    page,
    "GET",
    "",
    answerWith({
      state: "DATABASE_CHANGED",
      problem: problem("CLOUDFLARE_DATABASE_CHANGED"),
      databaseObjects: ["added_trigger"],
    }),
  );
  const recheck = await serve(
    page,
    "POST",
    "/recheck",
    failure(409, "CLOUDFLARE_SIGN_IN_NEEDED"),
  );
  await page.goto("/settings");
  const card = cardOf(page);
  await expect(card.getByRole("listitem")).toHaveText(["added_trigger"]);
  await expectAccessible(page, CARD);
  const again = card.getByRole("button", { name: "Check again" });
  const signInAgain = card.getByRole("button", {
    name: "Sign in to Cloudflare again",
  });
  await expect(signInAgain).toHaveCount(0);
  await again.click();
  await expect(signInAgain).toBeVisible();

  await expect(again).toBeEnabled();
  recheck.answer = answerWith();
  check.answer = recheck.answer;
  await again.click();
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
});

test("an old session signs in again and comes back to Settings", async ({
  page,
}) => {
  await serve(page, "GET", "", answerWith({ state: "NOT_CONNECTED" }));
  await serve(
    page,
    "POST",
    "/sign-in",
    failure(403, "CLOUDFLARE_SESSION_REQUIRED"),
  );
  await page.goto("/settings");
  await cardOf(page).getByRole("button", { name: "Connect" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Continue to Cloudflare" }).click();
  await expect(dialog.getByRole("alert")).toContainText("session is older");

  await page.route("**/api/auth/logout/", (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.route("**/sign-out/", (route) =>
    route.fulfill({ status: 302, headers: { location: "/sign-in/" } }),
  );
  await page.context().clearCookies();
  await dialog.getByRole("button", { name: "Sign in to Wazoo again" }).click();
  await page.waitForURL("**/sign-in/");
  const request = page.waitForRequest("**/api/auth/sign-in/");
  await page.route("**/api/auth/sign-in/", (route) => route.abort());
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "I already have an account" }).click();
  expect((await request).postDataJSON()).toMatchObject({ after: "cloudflare" });
});

for (const [name, changes, text, buttons] of [
  [
    "a setup that stopped",
    { state: "SETUP_FAILED", problem: problem("CLOUDFLARE_SUBDOMAIN_MISSING") },
    "Open Workers & Pages in the Cloudflare dashboard once",
    ["Continue the setup"],
  ],
  [
    "a Worker that refuses the key",
    { state: "UNREACHABLE", problem: problem("CLOUDFLARE_WORKER_REFUSED") },
    "refuses Wazoo's key",
    ["Sign in to Cloudflare again", "Check again"],
  ],
  [
    "a used up free plan",
    { state: "UNREACHABLE", problem: problem("CLOUDFLARE_DAILY_LIMIT") },
    "Wait until 00:00 UTC",
    ["Check again"],
  ],
  [
    "a failed update",
    { problem: problem("CLOUDFLARE_LIMIT_REACHED") },
    "allows no more databases",
    ["Update"],
  ],
  ["an update", { updateAvailable: true }, "Ada's account", ["Update"]],
  [
    "an old key that still works",
    { oldWorkers: ["wazoo-gateway-old"] },
    "wazoo-gateway-old",
    ["Sign in to Cloudflare again"],
  ],
  [
    "a declined search index",
    { searchByMeaning: false },
    "your own embedding key",
    ["Allow search by meaning"],
  ],
  [
    "a disconnected account",
    { state: "DISCONNECTED", oldWorkers: ["wazoo-gateway"] },
    "Connect the same account again",
    ["Connect again"],
  ],
  [
    "a disconnected account with two Workers left",
    { state: "DISCONNECTED", oldWorkers: ["wazoo-old", "wazoo-new"] },
    "you can delete them there",
    ["Connect again"],
  ],
  [
    "a failed attempt to connect again",
    {
      state: "DISCONNECTED",
      problem: problem("CLOUDFLARE_SETUP_INTERRUPTED"),
    },
    "Connect the same account again",
    ["Connect again", "Disconnect"],
  ],
  [
    "a deleted database",
    { state: "DATABASE_LOST", problem: problem("CLOUDFLARE_DATABASE_LOST") },
    "within 7 days",
    ["Check again", "Connect Cloudflare again", "Start empty"],
  ],
] as const) {
  test(`${name} says what to do`, async ({ page }) => {
    await serve(page, "GET", "", answerWith(changes));
    await page.goto("/settings");
    const card = cardOf(page);
    await expect(card).toContainText(text);
    for (const button of buttons) {
      await expect(card.getByRole("button", { name: button })).toBeVisible();
    }
    if (name === "an old key that still works") {
      await expect(card.getByRole("button", { name: "Check" })).toHaveCount(0);
    }
    if (name === "a disconnected account") {
      await expect(card).not.toContainText("not fully replaced");
      await expect(
        card.getByRole("button", { name: "Disconnect" }),
      ).toHaveCount(0);
    }
    if (name === "a disconnected account with two Workers left") {
      await expect(card.getByRole("listitem")).toHaveText([
        "wazoo-old",
        "wazoo-new",
      ]);
    }
    if (name === "a used up free plan") {
      await expect(card.getByRole("button", { name: "Sign in" })).toHaveCount(
        0,
      );
    }
    await expectAccessible(page, CARD);
  });
}

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("the card and the explanation are translated", async ({ page }) => {
    await serve(page, "GET", "", answerWith({ state: "NOT_CONNECTED" }));
    await page.goto("/settings");
    await cardOf(page).getByRole("button", { name: "Conectar" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "Cloudflare puede cobrarte",
    );
  });

  test("the Workers left after disconnecting are translated", async ({
    page,
  }) => {
    const changes = {
      state: "DISCONNECTED",
      oldWorkers: ["wazoo-old"],
    } as const;
    await serve(page, "GET", "", answerWith(changes));
    await page.goto("/settings");
    await expect(cardOf(page)).toContainText("Wazoo ya no usa estos Workers.");
  });
});
