import { urls } from "./harness/config";
import { newEmail, sql } from "./support/control";
import {
  createWorkosUser,
  expect,
  openWorkosLogin,
  signIn,
  submitWorkosLogin,
  test,
} from "./support/test";

const SESSION = "__Host-wazoo_console_token";
const WORKOS_LOGOUT = "/user_management/sessions/logout";
/** Matches the first request: a followed redirect is never intercepted. */
const SESSION_CHECK = "**/api/auth/session";

interface Account {
  uid: string;
  age_confirmed_at: string | null;
  country: string | null;
  country_given_at: string | null;
}

const accounts = (email: string) =>
  sql<Account>(
    "wazoo-api",
    "SELECT uid, age_confirmed_at, country, country_given_at FROM users WHERE email = ?",
    email,
  );

test("a new person gives their age and country and gets an account", async ({
  page,
  context,
}) => {
  const email = await newEmail();
  await createWorkosUser(email);
  await page.goto("/worlds/"); // Without a session, sign-in comes first.
  await expect(page).toHaveURL(/\/sign-in\/$/);
  const next = page.getByRole("button", { name: "Continue to sign in" });
  await expect(next).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(next).toBeDisabled();
  await page.locator("#country").selectOption({ label: "Mexico" });
  await next.click();
  await submitWorkosLogin(page, email);

  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  const [account] = await accounts(email);
  expect(Date.parse(account.age_confirmed_at ?? "")).toBeGreaterThan(0);
  expect(account.country).toBe("MX");
  expect(Date.parse(account.country_given_at ?? "")).toBeGreaterThan(0);
  const session = (await context.cookies()).find((c) => c.name === SESSION);
  expect(session).toMatchObject({ httpOnly: true, secure: true });
});

test("a country that is left out isn't offered, nor accepted if sent", async ({
  page,
}) => {
  await page.goto("/sign-in/");
  const offered = page.locator("#country option");
  await expect(offered.filter({ hasText: "Canada" })).toHaveCount(1);
  for (const name of ["Germany", "France", "Ireland", "Norway"]) {
    await expect(offered.filter({ hasText: name })).toHaveCount(0);
  }

  const email = await newEmail();
  await createWorkosUser(email);
  await openWorkosLogin(page, "DE"); // As a changed request would.
  await submitWorkosLogin(page, email);

  await expect(page).toHaveURL(/\/sign-in\/\?error=unfinished$/);
  await expect(page.getByText(/^One more step:/)).toBeVisible();
  expect(await accounts(email)).toEqual([]);
});

test("someone with an account is not asked for a country", async ({
  browser,
  email,
}) => {
  // An account from before the question was asked.
  await sql(
    "wazoo-api",
    "UPDATE users SET country = NULL, country_given_at = NULL WHERE email = ?",
    email,
  );
  const [before] = await accounts(email);
  const other = await browser.newContext({ baseURL: urls.console });
  const tab = await other.newPage();
  await tab.goto("/sign-in/");
  await tab.getByRole("checkbox").check();
  await tab.getByRole("button", { name: "I already have an account" }).click();
  await submitWorkosLogin(tab, email);
  await expect(tab.getByText("No Worlds yet.")).toBeVisible();
  await other.close();

  expect(await accounts(email)).toEqual([before]);
});

test("a new person who says they have an account is asked to finish", async ({
  page,
}) => {
  const email = await newEmail();
  await createWorkosUser(email);
  await page.goto("/sign-in/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "I already have an account" }).click();
  await submitWorkosLogin(page, email);

  await expect(page.getByText(/^One more step:/)).toBeVisible();
  expect(await accounts(email)).toEqual([]);

  await signIn(page, email); // Answering lets them in.
  expect(await accounts(email)).toHaveLength(1);
});

test("a new person who chose the wrong login can use another", async ({
  page,
  browser,
}) => {
  const right = await newEmail();
  await createWorkosUser(right);
  const other = await browser.newContext({ baseURL: urls.console });
  await signIn(await other.newPage(), right); // Has an account already.
  await other.close();

  const wrong = await newEmail();
  await createWorkosUser(wrong);
  await page.goto("/sign-in/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "I already have an account" }).click();
  await submitWorkosLogin(page, wrong);
  await page.getByRole("link", { name: "Use another account" }).click();
  await expect(page).toHaveURL(/\/sign-in\/$/);

  await signIn(page, right);
  await page.goto("/settings/");
  await expect(page.getByText(right).first()).toBeVisible();
  expect(await accounts(wrong)).toEqual([]);
});

test("someone whose age answer is missing gets no account", async ({
  page,
  context,
}) => {
  const email = await newEmail();
  await createWorkosUser(email);
  await openWorkosLogin(page);
  await context.clearCookies({ name: "wazoo_age_confirmed" });
  await submitWorkosLogin(page, email);

  await expect(page).toHaveURL(/\/sign-in\/\?error=unfinished$/);
  expect(await accounts(email)).toEqual([]);
});

test("an unverified email address gets no account", async ({ page }) => {
  const email = await newEmail();
  await createWorkosUser(email, false);

  await openWorkosLogin(page);
  await submitWorkosLogin(page, email);

  await expect(page).toHaveURL(/\/sign-in\/$/);
  expect(await accounts(email)).toEqual([]);
});

test("signing in again returns to the same account", async ({
  page,
  browser,
  email,
}) => {
  const [before] = await accounts(email);
  const other = await browser.newContext({ baseURL: urls.console });
  await signIn(await other.newPage(), email);
  await other.close();

  expect(await accounts(email)).toEqual([before]);
  await page.goto("/settings/");
  await expect(page.getByText(before.uid)).toBeVisible();
});

test("an expired session goes back to sign-in", async ({
  page,
  context,
  email,
}) => {
  // Leave the Console first: a page that is still loading signs itself out when
  // the session expires, and that can interrupt the visit below.
  await page.goto("about:blank");
  const [{ uid }] = await accounts(email);
  await sql(
    "wazoo-api",
    "UPDATE platform_api_tokens SET expires_at = '2020-01-01T00:00:00.000Z' WHERE user_uid = ?",
    uid,
  );

  await page.goto("/worlds/");

  await expect(page).toHaveURL(/\/sign-in\/$/);
  const names = (await context.cookies()).map((cookie) => cookie.name);
  expect(names).not.toContain(SESSION);
});

test("signing out ends the session everywhere it could be used", async ({
  page,
  context,
  email,
}) => {
  const [{ uid }] = await accounts(email);
  const session = (await context.cookies()).find((c) => c.name === SESSION);
  const otherTab = await context.newPage();
  await otherTab.goto("/worlds/");
  await expect(otherTab.getByText("No Worlds yet.")).toBeVisible();

  const logout = page.waitForRequest(
    (request) => new URL(request.url()).pathname === WORKOS_LOGOUT,
  );
  await page.getByRole("button", { name: "User menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();

  // WorkOS only returns to an address in the dashboard's "Sign-out URIs", which
  // the emulator doesn't check. If this changes, change it there first.
  const returnTo = new URL((await logout).url()).searchParams.get("return_to");
  expect(returnTo).toBe(`${urls.console}/sign-in`);
  await expect(page).toHaveURL(/\/sign-in\/$/);
  await expect(otherTab).toHaveURL(/\/sign-in\/$/);
  // A copy of the cookie is worthless, because the platform revoked it.
  const replay = await fetch(`${urls.api}/v1/users/me`, {
    headers: { Authorization: `Bearer ${session?.value}` },
  });
  expect(replay.status).toBe(401);
  expect(
    await sql(
      "wazoo-api",
      "SELECT uid FROM platform_api_tokens WHERE user_uid = ?",
      uid,
    ),
  ).toEqual([]);
  await page.goto("/worlds/");
  await expect(page).toHaveURL(/\/sign-in\/$/);
});

test("an outage offers a retry and keeps the person signed in", async ({
  page,
  email,
}) => {
  // The page loads, then the browser's own session check fails.
  await page.route(SESSION_CHECK, (route) => route.fulfill({ status: 503 }));
  await page.goto("/worlds/");
  await expect(page.getByText("You are still signed in.")).toBeVisible();

  await page.unroute(SESSION_CHECK);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  await page.goto("/settings/");
  await expect(page.getByText(email).first()).toBeVisible();
});
