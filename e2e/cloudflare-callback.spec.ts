import { expect, test } from "@playwright/test";
import {
  answerWith,
  expectAccessible,
  failure,
  problem,
  serve,
  SIGN_IN_URL,
  signIn,
} from "./cloudflare-api";

const RETURN = "/cloudflare/callback?state=e2e-state&code=e2e-code";
const ACCOUNTS = [
  { id: "a".repeat(32), name: "Personal" },
  { id: "b".repeat(32), name: "Company" },
];
const signInAnswer = {
  json: { url: SIGN_IN_URL, expireTime: "2026-12-24T00:00:00Z" },
};

test.beforeEach(({ page }) => signIn(page));

test("coming back finishes the setup once", async ({ page }) => {
  const finish = await serve(page, "POST", "/finish", answerWith());
  await page.goto(RETURN);
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "account is connected",
  );
  expect(finish.sent).toEqual([{ state: "e2e-state", code: "e2e-code" }]);
  await expect(
    page.getByRole("link", { name: "Cloudflare settings" }),
  ).toBeVisible();
  await expectAccessible(page, "main");
});

test("Cloudflare access that may still exist is mentioned", async ({
  page,
}) => {
  const accessNotice = "The API's English text";
  const notice = page.getByText("permission for every Worker and every D1");
  const finish = await serve(page, "POST", "/finish", {
    json: { ...answerWith().json, accessNotice },
  });
  await page.goto(RETURN);
  await expect(page.getByText("account is connected")).toBeVisible();
  await expect(notice).toBeVisible();
  await expect(page.getByText(accessNotice)).toHaveCount(0);
  await expectAccessible(page, "main");

  finish.answer = failure(409, "CLOUDFLARE_NO_ACCOUNT", { accessNotice });
  await page.goto(RETURN);
  await expect(notice).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
});

test("the code leaves the address before anything is sent", async ({
  page,
}) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (/\/(v1|api)\//.test(request.url())) seen.push(page.url());
    expect(request.headers().referer ?? "").not.toContain("e2e-code");
  });
  const finish = await serve(page, "POST", "/finish", answerWith());
  const response = await page.goto(RETURN);
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByText("account is connected")).toBeVisible();
  expect(finish.sent).toHaveLength(1);
  expect(seen.length).toBeGreaterThan(1);
  expect(seen.filter((url) => url.includes("?"))).toEqual([]);
  const state = await page.evaluate(() => JSON.stringify(history.state));
  expect(state).not.toContain("e2e-code");

  await page.getByRole("link", { name: "Cloudflare settings" }).click();
  await expect(page).toHaveURL(/\/settings\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/cloudflare\/callback\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Connect Cloudflare",
  );
  expect(finish.sent).toHaveLength(1);
});

test("an update that is not finished says so, and that the worlds work", async ({
  page,
}) => {
  const updating = answerWith({
    problem: problem("CLOUDFLARE_WORKER_UPDATING"),
  });
  await serve(page, "POST", "/finish", updating);
  await page.goto(RETURN);
  const main = page.getByRole("main");
  await expect(main.getByRole("status")).toContainText("account is connected");
  await expect(main.getByRole("alert")).toContainText("Your worlds work");
  await expect(
    main.getByRole("link", { name: "Cloudflare settings" }),
  ).toBeVisible();
  await expectAccessible(page, "main");
});

test("a finished setup that does not work is not called connected", async ({
  page,
}) => {
  const code = "CLOUDFLARE_DATABASE_CHANGED";
  await serve(
    page,
    "POST",
    "/finish",
    answerWith({ state: "DATABASE_CHANGED", problem: problem(code) }),
  );
  await page.goto(RETURN);
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toContainText("has stopped using it");
  await expect(main.getByText("account is connected")).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "Cloudflare settings" }),
  ).toBeVisible();
});

test("an old sign-in does not claim a connection that works", async ({
  page,
}) => {
  await serve(
    page,
    "POST",
    "/finish",
    failure(400, "CLOUDFLARE_SIGN_IN_INVALID"),
  );
  await serve(page, "GET", "", answerWith());
  await page.goto(RETURN);
  const status = page.getByRole("main").getByRole("status");
  await expect(status).toContainText("can't tell whether this sign-in");
  await expectAccessible(page, "main");
});

test("a page that was loaded again follows the running setup", async ({
  page,
}) => {
  await page.clock.install();
  await serve(
    page,
    "POST",
    "/finish",
    failure(400, "CLOUDFLARE_SIGN_IN_INVALID"),
  );
  const check = await serve(
    page,
    "GET",
    "",
    answerWith({ state: "SETTING_UP" }),
  );
  await page.goto(RETURN);
  const status = page.getByRole("main").getByRole("status");
  await expect(status).toContainText("can take over a minute");
  await expectAccessible(page, "main");
  await expect.poll(() => check.sent.length).toBeGreaterThan(0);
  check.answer = answerWith();
  await page.clock.runFor(5000);
  await expect(status).toContainText("a working Cloudflare connection");
});

test("a setup that failed after a lost answer can be continued", async ({
  page,
}) => {
  await page.route(/\/cloudflare\/finish\/?$/, (route) => route.abort());
  await serve(
    page,
    "GET",
    "",
    answerWith({
      state: "SETUP_FAILED",
      problem: problem("CLOUDFLARE_SETUP_FAILED"),
    }),
  );
  await serve(page, "POST", "/sign-in", signInAnswer);
  await page.goto(RETURN);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "continues where it stopped",
  );
  await page
    .getByRole("button", { name: "Sign in to Cloudflare again" })
    .click();
  await page.waitForURL(SIGN_IN_URL);
});

test("declining changes nothing and sends nothing", async ({ page }) => {
  const finish = await serve(page, "POST", "/finish", answerWith());
  await page.goto("/cloudflare/callback?error=access_denied&state=e2e-state");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Nothing was changed",
  );
  await expectAccessible(page, "main");
  expect(finish.sent).toHaveLength(0);
});

test("one of several accounts is chosen by keyboard", async ({ page }) => {
  await serve(
    page,
    "POST",
    "/finish",
    failure(409, "CLOUDFLARE_ACCOUNT_CHOICE_NEEDED", { accounts: ACCOUNTS }),
  );
  const again = await serve(page, "POST", "/sign-in", signInAnswer);
  await page.goto(RETURN);
  const choice = page.getByRole("group", {
    name: "Where should Wazoo store your worlds?",
  });
  await expect(choice.getByRole("radio")).toHaveCount(2);
  await expectAccessible(page, "main");
  await page.getByRole("button", { name: "Continue to Cloudflare" }).click();
  expect(again.sent).toHaveLength(0);
  await choice.getByRole("radio", { name: "Personal" }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForURL(SIGN_IN_URL);
  expect(again.sent).toEqual([{ accountId: ACCOUNTS[1]!.id }]);
});

for (const [status, code, text, next] of [
  [409, "CLOUDFLARE_SUBDOMAIN_MISSING", "never used Workers", "button"],
  [409, "CLOUDFLARE_PERMISSION_MISSING", "allow access to Workers", "button"],
  [409, "CLOUDFLARE_ACCOUNT_MISMATCH", "holds your worlds", "button"],
  [409, "CLOUDFLARE_DISCONNECT_FIRST", "Disconnect it before", "link"],
  [409, "CLOUDFLARE_DATABASE_LOST", "within 7 days", "link"],
  [502, "CLOUDFLARE_DAILY_LIMIT", "Wait until 00:00 UTC", "link"],
  [502, "CLOUDFLARE_ROWS_READ_LIMIT", "read no more rows today", "link"],
  [502, "CLOUDFLARE_ROWS_WRITTEN_LIMIT", "write no more rows today", "link"],
  [502, "CLOUDFLARE_DATABASE_FULL", "reached its size limit", "link"],
  [502, "CLOUDFLARE_STORAGE_FULL", "no D1 storage left", "link"],
  [502, "CLOUDFLARE_DATABASE_MISMATCH", "is an old copy", "link"],
  [502, "CLOUDFLARE_SOMETHING_NEW", "Something went wrong", "link"],
  [500, "INTERNAL", "Something went wrong", "button"],
  [403, "CLOUDFLARE_SESSION_REQUIRED", "Sign in to Wazoo again", "link"],
] as const) {
  test(`${code} says what to do`, async ({ page }) => {
    await serve(page, "POST", "/finish", failure(status, code));
    await page.goto(RETURN);
    const main = page.getByRole("main");
    await expect(main.getByRole("alert")).toContainText(text);
    await expect(
      main.getByRole("button", { name: "Sign in to Cloudflare again" }),
    ).toHaveCount(next === "button" ? 1 : 0);
    await expect(
      main.getByRole("link", { name: "Cloudflare settings" }),
    ).toBeVisible();
    await expectAccessible(page, "main");
  });
}

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("the page is translated", async ({ page }) => {
    await serve(page, "POST", "/finish", {
      json: { ...answerWith().json, accessNotice: "The API's English text" },
    });
    await page.goto(RETURN);
    await expect(page.getByText("revoca Wazoo en Cloudflare")).toBeVisible();
    await expect(page.getByRole("main").getByRole("status")).toContainText(
      "Tu cuenta de Cloudflare está conectada",
    );
  });
});
