import type { Page } from "@playwright/test";
import { data, sparql } from "./support/api";
import {
  authorize,
  connect,
  goToCloudflare,
  inCloudflare,
  openCard,
  setDeleted,
  storedByWazoo,
  storedInCloudflare,
} from "./support/cloudflare";
import { sql } from "./support/control";
import { runInEditor } from "./support/editor";
import { expect, test } from "./support/test";
import { createToken, createWorld, type OpenWorld } from "./support/worlds";

const FACT = `INSERT DATA { <urn:ada> <urn:name> "Ada" }`;
const ASK = `ASK { <urn:ada> <urn:name> "Ada" }`;
const NOTHING = { facts: 0, texts: 0 };

/** Connects Cloudflare and creates a world there, with one fact in it. */
async function worldInCloudflare(page: Page, email: string) {
  await connect(page, email);
  const id = await createWorld(page, "My own storage");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  const [database] = (await inCloudflare(email)).databases;
  return { id, token, database };
}

const ask = ({ id, token }: OpenWorld) =>
  data(token, "POST", `${id}/sparql`, { query: ASK });

async function expectFact(world: OpenWorld) {
  const answer = await sparql(world.token, world.id, ASK);
  expect(answer.json()).toMatchObject({ boolean: true });
}

async function disconnect(page: Page) {
  const card = await openCard(page);
  await card.getByRole("button", { name: "Disconnect" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disconnect" })
    .click();
  await expect(card.getByText("Disconnected", { exact: true })).toBeVisible();
  return card;
}

/** Deletes the database in Cloudflare, and lets Wazoo find that out. */
async function loseDatabase(page: Page, email: string, uuid: string) {
  await setDeleted(email, uuid, true);
  await goToCloudflare(page, "Sign in to Cloudflare again");
  await authorize(page, email);
  await expect(
    page.getByText("The Wazoo database was deleted or emptied in Cloudflare."),
  ).toBeVisible();
  const card = await openCard(page);
  await expect(card.getByText("Database lost", { exact: true })).toBeVisible();
  return card;
}

test("a world in the person's own Cloudflare holds all of its data there", async ({
  page,
  email,
}) => {
  await connect(page, email);
  const { databases, openSignIns } = await inCloudflare(email);
  expect(databases).toHaveLength(1);
  expect(openSignIns, "Wazoo gave its access up").toBe(0);

  await page.goto("/worlds/");
  await page.getByRole("button", { name: "Create World" }).click();
  await expect(
    page.getByText("This world will be stored in your Cloudflare account."),
  ).toBeVisible();
  const id = await createWorld(page, "My own storage");
  await createToken(page, id, "Console");

  await page.goto(`/worlds/${id}/import/`);
  await page.getByRole("button", { name: "Paste text" }).click();
  await page.getByRole("button", { name: "Plain text" }).click();
  const text = "The harbour freezes in January.\nGulls nest on the pier.";
  await page.getByRole("textbox").last().fill(text);
  await page.getByRole("button", { name: "Execute Import" }).click();
  await expect(page.getByText(/2 text chunks/)).toBeVisible();

  await page.goto(`/worlds/${id}/search/`);
  await page.getByPlaceholder(/^e\.g\. Find references/).fill("harbour");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(
    page.getByRole("cell", { name: "The harbour freezes in January." }),
  ).toBeVisible();

  await page.goto(`/worlds/${id}/sparql/`);
  await runInEditor(page, FACT);
  await expect(page.getByText("Update Successful")).toBeVisible();
  await runInEditor(page, "SELECT ?name { <urn:ada> <urn:name> ?name }");
  await expect(page.getByRole("cell", { name: "Ada" })).toBeVisible();

  const theirs = await storedInCloudflare(email, databases[0].uuid, id);
  expect(theirs.facts).toBeGreaterThan(0);
  expect(theirs.texts).toBeGreaterThanOrEqual(2);
  expect(await storedByWazoo(id)).toEqual(NOTHING);
});

test("disconnecting stops the world and keeps its data for the next time", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);

  await disconnect(page);
  expect((await ask(world)).status).toBeGreaterThanOrEqual(400);
  const { uuid } = world.database;
  const kept = await storedInCloudflare(email, uuid, world.id);
  expect(kept.facts).toBeGreaterThan(0);

  // The second name is a known bug, which the next journey is about.
  await connect(page, email, /^(Connect again|Sign in to Cloudflare again)$/);
  await expectFact(world);
  expect((await inCloudflare(email)).databases).toHaveLength(1);
});

test("after disconnecting, the settings offer to connect again", async ({
  page,
  email,
}) => {
  test.fail(
    true,
    "The API lists the Worker of the deleted key in oldWorkers, so the Console says that a key is not fully replaced.",
  );
  await connect(page, email);
  const card = await disconnect(page);
  await expect(card.getByText(/key is not fully replaced/)).toHaveCount(0);
  await expect(
    card.getByRole("button", { name: "Connect again" }),
  ).toBeVisible();
});

test("a database that is deleted and restored in Cloudflare brings the world back", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);
  const { uuid } = world.database;
  const card = await loseDatabase(page, email, uuid);
  await expect(card.getByText(`d1 undelete ${uuid}`)).toBeVisible();
  expect((await ask(world)).status).toBeGreaterThanOrEqual(400);

  await setDeleted(email, uuid, false);
  await connect(page, email, "Connect Cloudflare again");
  await expect(
    page.getByText("Wazoo found your old database again and uses it"),
  ).toBeVisible();
  await expectFact(world);
});

test("starting empty gives up the lost world, and a new one works", async ({
  page,
  email,
}) => {
  const lost = await worldInCloudflare(page, email);
  const card = await loseDatabase(page, email, lost.database.uuid);

  await card.getByRole("button", { name: "Start empty" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("My own storage")).toBeVisible();
  await dialog.getByRole("button", { name: /^Give up the worlds/ }).click();
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
  await page.goto("/worlds/");
  await expect(page.getByText("No Worlds yet.")).toBeVisible();
  expect((await ask(lost)).status).toBeGreaterThanOrEqual(400);

  const id = await createWorld(page, "A new start");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  await expectFact({ id, token });
  const { databases } = await inCloudflare(email);
  const fresh = databases.find(({ deleted }) => !deleted)!;
  const stored = await storedInCloudflare(email, fresh.uuid, id);
  expect(stored.facts).toBeGreaterThan(0);
});

test("a new account has one world from us, and more in its own Cloudflare", async ({
  page,
  email,
}) => {
  await sql(
    "wazoo-api",
    "UPDATE users SET create_time = '2100-01-02T00:00:00.000Z' WHERE email = ?",
    email,
  );
  const first = await createWorld(page, "Stored by Wazoo");
  await page.getByRole("button", { name: "Create World" }).click();
  await page.getByLabel("Display name").fill("One too many");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText(/Your account can have 1 World/)).toBeVisible();

  await connect(page, email);
  const [{ uuid }] = (await inCloudflare(email)).databases;
  for (const name of ["Second", "Third"]) {
    const id = await createWorld(page, name);
    const token = await createToken(page, id, "Console");
    await sparql(token, id, FACT);
    const stored = await storedInCloudflare(email, uuid, id);
    expect(stored.facts).toBeGreaterThan(0);
  }
  const token = await createToken(page, first, "Console");
  await sparql(token, first, FACT);
  expect((await storedByWazoo(first)).facts).toBeGreaterThan(0);
  expect((await storedInCloudflare(email, uuid, first)).facts).toBe(0);
});

test("declining at Cloudflare changes nothing", async ({ page, email }) => {
  await goToCloudflare(page, "Connect Cloudflare");
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(
    page.getByText("Nothing was changed in Cloudflare."),
  ).toBeVisible();

  const card = await openCard(page);
  await expect(card.getByText("Not connected", { exact: true })).toBeVisible();
  expect(await inCloudflare(email)).toEqual({
    databases: [],
    openSignIns: 0,
    workers: [],
  });
  const id = await createWorld(page, "Stored by Wazoo");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  expect((await storedByWazoo(id)).facts).toBeGreaterThan(0);
});
