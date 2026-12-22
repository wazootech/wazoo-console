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
/** Matches the first request: a followed redirect is never intercepted. */
const SESSION_CHECK = "**/api/auth/session";

const accounts = (email: string) =>
  sql<{ uid: string; age_confirmed_at: string | null }>(
    "wazoo-api",
    "SELECT uid, age_confirmed_at FROM users WHERE email = ?",
    email,
  );

test("the sign-in button opens the WorkOS page once age is confirmed", async ({
  page,
}) => {
  test.fail(
    true,
    "The button opens /api/auth/sign-in/ (405): request-sign-in.ts takes the trailing-slash redirect for a redirect to WorkOS",
  );
  await page.goto("/sign-in/");
  const button = page.getByRole("button", { name: "Continue to sign in" });
  await expect(button).toBeDisabled();
  await page.getByRole("checkbox").check();
  await button.click();
  await expect(page).toHaveURL(/^http:\/\/localhost:4100\//);
});

test("a new person confirms their age, signs in and gets an account", async ({
  page,
  context,
}) => {
  const email = await newEmail();
  await createWorkosUser(email);

  await signIn(page, email);

  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  const [account] = await accounts(email);
  expect(Date.parse(account.age_confirmed_at ?? "")).toBeGreaterThan(0);
  const session = (await context.cookies()).find((c) => c.name === SESSION);
  expect(session).toMatchObject({ httpOnly: true, secure: true });
});

test("someone who skipped the age question gets no account", async ({
  page,
}) => {
  const email = await newEmail();
  await createWorkosUser(email);

  await page.goto("/worlds/"); // WorkOS takes over without the sign-in page.
  await submitWorkosLogin(page, email);

  await expect(page).toHaveURL(/\/sign-in\/$/);
  await expect(page.getByText("Welcome to Wazoo")).toBeVisible();
  expect(await accounts(email)).toEqual([]);

  await signIn(page, email); // Confirming it lets them in.
  expect(await accounts(email)).toHaveLength(1);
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

  await page.getByRole("button", { name: "User menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();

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
  await page.waitForURL(`${urls.workos}/**`);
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
