import { readFile } from "node:fs/promises";
import { urls } from "./harness/config";
import {
  data,
  importInto,
  platform,
  sessionToken,
  sparql,
} from "./support/api";
import { newEmail, sql } from "./support/control";
import { createWorkosUser, expect, signIn, workosUsers } from "./support/test";
import { createWorld, test } from "./support/worlds";

const FACT = `INSERT DATA { <urn:ada> <urn:name> "Ada" }`;
const ASK = `ASK { <urn:ada> <urn:name> "Ada" }`;

test("a platform token does only what its scopes allow, until revoked", async ({
  page,
  email,
}) => {
  await page.goto("/tokens/");
  await page.getByRole("button", { name: "Create Token" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("reader");
  await dialog.getByLabel("Scopes").fill("users.read worlds.read");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Show token" }).click();
  const secret = page.locator("code").filter({ hasText: /^wzp_/ });
  const token = await secret.innerText();

  const me = await platform(token, "GET", "/users/me");
  expect(me.text).toContain(email);
  const write = await platform(token, "POST", "/worlds", { displayName: "No" });
  expect(write.status).toBe(403);

  await page.getByRole("button", { name: "Revoke token reader" }).click();
  await expect(
    page.getByRole("button", { name: "Revoke token reader" }),
  ).toHaveCount(0);
  expect((await platform(token, "GET", "/users/me")).status).toBe(401);
});

test("a second person can't see or change the first person's data", async ({
  world,
  browser,
}) => {
  await sparql(world.token, world.id, FACT);
  const context = await browser.newContext({ baseURL: urls.console });
  const page = await context.newPage();
  const email = await newEmail();
  await createWorkosUser(email);
  await signIn(page, email);
  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  await page.goto(`/worlds/${world.id}/`);
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByText("Journey world")).toHaveCount(0);

  const session = await sessionToken(context);
  for (const [method, path, body] of [
    ["GET", `/worlds/${world.id}`],
    [
      "PATCH",
      `/worlds/${world.id}`,
      { world: { state: "SUSPENDED" }, updateMask: "state" },
    ],
    ["DELETE", `/worlds/${world.id}`],
    ["GET", `/worlds/${world.id}/auth/tokens`],
    ["POST", `/worlds/${world.id}/auth/tokens`, { name: "Stolen" }],
    ["GET", `/worlds/${world.id}/usage`],
    ["GET", `/worlds/${world.id}/billing`],
  ] as [string, string, object?][]) {
    const answer = await platform(session, method, path, body);
    expect([403, 404], `${method} ${path}`).toContain(answer.status);
  }
  await createWorld(page, "Second person's world");
  const direct = await data(session, "POST", `${world.id}/sparql`, {
    query: ASK,
  });
  expect([401, 403]).toContain(direct.status);
  await context.close();

  const intact = await sparql(world.token, world.id, ASK);
  expect(intact.json()).toMatchObject({ boolean: true });
});

test("usage counts what a world was asked to do", async ({ page, world }) => {
  await importInto(world.token, world.id, "text/turtle", "<urn:a> <urn:b> 1 .");
  await sparql(world.token, world.id, ASK);

  await expect(async () => {
    await page.goto(`/worlds/${world.id}/usage/`);
    const main = page.getByRole("main");
    await expect(main).toContainText(/Quads imported\s*1/, { timeout: 2_000 });
    await expect(main).toContainText(/SPARQL runs\s*[1-9]/, { timeout: 500 });
  }).toPass({ timeout: 40_000 }); // Worlds API saves counts every 10 s.
});

test("going over a world's limit shows a warning", async ({ page, world }) => {
  await sql(
    "wazoo-api",
    "INSERT INTO world_limits (world_id, metric, limit_quantity) VALUES (?, 'API_CALLS', 10)",
    world.id,
  );
  await sql(
    "wazoo-api",
    "INSERT INTO usage_events (uid, user_uid, world_id, metric, quantity, unit) SELECT 'usage-' || world_id, user_uid, world_id, 'API_CALLS', 11, 'count' FROM worlds WHERE world_id = ?",
    world.id,
  );
  await page.goto(`/worlds/${world.id}/usage/`);
  await expect(
    page.getByText("This world has exceeded one or more usage limits."),
  ).toBeVisible();
});

test("writes over the free plan's daily budget are refused, reads are not", async ({
  world,
}) => {
  const block = (n: number) =>
    Array.from(
      { length: 100 },
      (_, i) => `<urn:s${n}-${i}> <urn:p> "${i}" .`,
    ).join("\n");
  await sparql(world.token, world.id, FACT);
  let refusal = "";
  for (let n = 0; n < 20 && !refusal; n++) {
    const answer = await data(world.token, "POST", `${world.id}/import`, {
      contentType: "text/turtle",
      data: block(n),
    });
    if (answer.status !== 200) refusal = `${answer.status} ${answer.text}`;
  }
  expect(refusal).toMatch(/^429 .*WRITE_BUDGET_EXCEEDED/);
  const read = await sparql(world.token, world.id, ASK);
  expect(read.json()).toMatchObject({ boolean: true });
});

test("a person can export their data, then delete the account for good", async ({
  page,
  context,
  email,
  world,
}) => {
  await sparql(world.token, world.id, FACT);
  const session = await sessionToken(context);
  await page.goto("/settings/");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export my data" }).click();
  const file = await readFile(await (await waiting).path(), "utf8");
  const exported = JSON.parse(file) as { worlds: object[] };
  expect(file).toContain(email);
  expect(exported.worlds).toMatchObject([{ id: world.id }]);
  expect(file).not.toContain(world.token);

  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("button", { name: "Permanently delete account" })
    .click();
  await page.waitForURL(/\/sign-in\/$/);
  expect(
    (await context.cookies()).filter((cookie) => cookie.name === "wos-session"),
  ).toEqual([]);
  expect(await workosUsers(email)).toEqual([]);

  expect((await platform(session, "GET", "/users/me")).status).toBe(401);
  const refused = await data(world.token, "POST", `${world.id}/sparql`, {
    query: ASK,
  });
  expect(refused.status).toBeGreaterThanOrEqual(400);
  const left = await sql(
    "wazoo-api",
    "SELECT uid FROM users WHERE email = ?",
    email,
  );
  expect(left).toEqual([]);

  // The same address can sign up again, and starts with nothing.
  await createWorkosUser(email);
  await signIn(page, email);
  await expect(page.getByText("No Worlds yet.")).toBeVisible();
});

test("the console works in Spanish and remembers it", async ({
  page,
  email,
}) => {
  expect(email).toBeTruthy();
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByRole("heading", { name: "Mundos" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.getByRole("button", { name: "Crear mundo" }).click();
  await page.getByLabel("Nombre para mostrar").fill("Diario");
  await page.getByRole("button", { name: "Crear", exact: true }).click();
  await expect(page.getByText("Mundo creado correctamente.")).toBeVisible();

  await page.goto("/settings/");
  await expect(
    page.getByRole("heading", { name: "Configuración" }),
  ).toBeVisible();
});
