import { WORLD_LIMIT_SINCE } from "./harness/config";
import { runDailyJob, sql } from "./support/control";
import { data, platform, sessionToken, sparql } from "./support/api";
import { expect } from "./support/test";
import { createToken, createWorld, test } from "./support/worlds";

const FACT = `INSERT DATA { <urn:ada> <urn:name> "Ada" }`;
const ASK = `ASK { <urn:ada> <urn:name> "Ada" }`;

test("a created world is listed and opens with its details", async ({
  page,
  email,
}) => {
  expect(email).toBeTruthy();
  const id = await createWorld(page, "Field notes");

  await page.getByRole("link", { name: /Field notes/ }).click();

  await expect(page).toHaveURL(new RegExp(`/worlds/${id}/`));
  await expect(
    page.getByRole("heading", { name: "Field notes" }),
  ).toBeVisible();
  await expect(page.getByText(id).first()).toBeVisible();
  await expect(page.getByText(/^active$/i)).toBeVisible();
});

test("a world token works until it is revoked", async ({ page, world }) => {
  const second = await createToken(page, world.id, "Support agent");
  await sparql(second, world.id, FACT);

  await page
    .getByRole("button", { name: "Revoke token Support agent" })
    .click();
  await expect(page.getByText("Support agent")).toHaveCount(0);

  const refused = await data(second, "POST", `${world.id}/sparql`, {
    query: ASK,
  });
  expect(refused.status).toBe(401);
  const other = await sparql(world.token, world.id, ASK);
  expect(other.json()).toMatchObject({ boolean: true });
});

test("a world token opens no other world of the same person", async ({
  page,
  world,
}) => {
  const other = await createWorld(page, "Other world");
  const answer = await data(world.token, "POST", `${other}/sparql`, {
    query: ASK,
  });
  expect([401, 403, 404]).toContain(answer.status);
});

test("a deleted world stops working, and restoring it brings its data back", async ({
  page,
  context,
  world,
}) => {
  const session = await sessionToken(context);
  await sparql(world.token, world.id, FACT);

  await page.goto(`/worlds/${world.id}/`);
  await page.getByRole("button", { name: "Delete" }).first().click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Delete" });
  await expect(confirm).toBeDisabled();
  await dialog.getByPlaceholder(world.id).fill(world.id);
  await confirm.click();
  await page.waitForURL("**/worlds/");
  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  const deleted = await data(world.token, "POST", `${world.id}/sparql`, {
    query: ASK,
  });
  expect(deleted.status).toBeGreaterThanOrEqual(400);

  // The console has no restore button; the API and SDK do it.
  const restored = await platform(
    session,
    "POST",
    `/worlds/${world.id}/undelete`,
  );
  expect(restored.status, restored.text).toBe(200);
  await page.reload();
  await expect(page.getByText("Journey world")).toBeVisible();
  const token = await createToken(page, world.id, "After restore");
  const answer = await sparql(token, world.id, ASK);
  expect(answer.json()).toMatchObject({ boolean: true });
});

test("a world deleted 30 days ago is erased for good", async ({
  context,
  world,
}) => {
  const session = await sessionToken(context);
  await sparql(world.token, world.id, FACT);
  const removed = await platform(session, "DELETE", `/worlds/${world.id}`);
  expect(removed.status).toBeLessThan(300);

  const facts = () =>
    sql("worlds-api", "SELECT 1 FROM quads WHERE world_id = ?", world.id);
  await runDailyJob();
  expect(await facts()).toHaveLength(1);

  for (const repo of ["worlds-api", "wazoo-api"] as const) {
    await sql(
      repo,
      "UPDATE worlds SET expire_time = '2020-01-01T00:00:00.000Z' WHERE world_id = ?",
      world.id,
    );
  }
  await runDailyJob();
  expect(await facts()).toEqual([]);
  const late = await platform(session, "POST", `/worlds/${world.id}/undelete`);
  expect(late.text).toContain("WORLD_RESTORE_EXPIRED");
});

test("a suspended world refuses reads and writes until it is resumed", async ({
  page,
  context,
  world,
}) => {
  const session = await sessionToken(context);
  const setState = (state: string) =>
    platform(session, "PATCH", `/worlds/${world.id}`, {
      world: { state },
      updateMask: "state",
    });
  await sparql(world.token, world.id, FACT);

  const suspended = await setState("SUSPENDED");
  expect(suspended.status, suspended.text).toBe(200);
  for (const query of [ASK, FACT]) {
    const answer = await data(world.token, "POST", `${world.id}/sparql`, {
      query,
    });
    expect(answer.status).toBeGreaterThanOrEqual(400);
  }
  await page.goto(`/worlds/${world.id}/`);
  await expect(page.getByText(/^suspended$/i)).toBeVisible();

  const resumed = await setState("ACTIVE");
  expect(resumed.status, resumed.text).toBe(200);
  const token = await createToken(page, world.id, "After resume");
  const answer = await sparql(token, world.id, ASK);
  expect(answer.json()).toMatchObject({ boolean: true });
});

test("the eleventh world is refused with a reason", async ({
  page,
  context,
  email,
}) => {
  expect(email).toBeTruthy();
  const session = await sessionToken(context);
  for (let n = 1; n <= 10; n++) {
    const made = await platform(session, "POST", "/worlds", {
      displayName: `World ${n}`,
    });
    expect(made.status, made.text).toBeLessThan(300);
  }

  await page.goto("/worlds/");
  await page.getByRole("button", { name: "Create World" }).click();
  await page.getByLabel("Display name").fill("One too many");
  await page.getByRole("button", { name: "Create", exact: true }).click();

  await expect(page.getByText(/can have 10 worlds/)).toBeVisible();
});

test("a new account can have one world, and make room for another", async ({
  page,
  context,
  email,
}) => {
  await sql(
    "wazoo-api",
    "UPDATE users SET create_time = ? WHERE email = ?",
    WORLD_LIMIT_SINCE,
    email,
  );
  const id = await createWorld(page, "Only world");
  const session = await sessionToken(context);

  await page.goto(`/worlds/${id}/billing/`);
  await expect(page.getByText("1 / 1 (100%)")).toBeVisible();
  await expect(page.getByText(/exceeded its plan limits/)).toHaveCount(0);

  await page.goto("/worlds/");
  await page.getByRole("button", { name: "Create World" }).click();
  await page.getByLabel("Display name").fill("One too many");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText(/can have 1 world\./)).toBeVisible();

  const gone = await platform(session, "DELETE", `/worlds/${id}`);
  expect(gone.status, gone.text).toBeLessThan(300);
  await createWorld(page, "Next world");
  const restored = await platform(session, "POST", `/worlds/${id}/undelete`);
  expect(restored.status, restored.text).toBe(429);
});
