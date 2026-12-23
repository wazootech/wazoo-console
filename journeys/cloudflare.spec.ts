import type { Page } from "@playwright/test";
import { data, platform, sessionToken, sparql } from "./support/api";
import {
  authorize,
  connect,
  decline,
  disconnect,
  goToCloudflare,
  inCloudflare,
  openCard,
  setDeleted,
} from "./support/cloudflare";
import { sql } from "./support/control";
import { runInEditor } from "./support/editor";
import { NOTHING, storedByWazoo, storedInCloudflare } from "./support/storage";
import { expect, test } from "./support/test";
import { createToken, createWorld, type OpenWorld } from "./support/worlds";

const FACT = `INSERT DATA { <urn:ada> <urn:name> "Ada" }`;
const ASK = `ASK { <urn:ada> <urn:name> "Ada" }`;
/** The second name is a known bug, which one journey below is about. */
const AGAIN = /^(Connect again|Sign in to Cloudflare again)$/;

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

/** Expects one exact refusal, so that a crash can't pass for it. */
async function expectRefusal(
  world: OpenWorld,
  status: number,
  code: string,
  message: string,
) {
  const answer = await ask(world);
  expect(answer.status, answer.text).toBe(status);
  const { error } = answer.json<{ error: { code: string; message: string } }>();
  expect(error.code).toBe(code);
  expect(error.message).toContain(message);
}

async function expectFact(world: OpenWorld) {
  const answer = await sparql(world.token, world.id, ASK);
  expect(answer.json()).toMatchObject({ boolean: true });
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
  context,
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
  const token = await createToken(page, id, "Console");
  // Records and vectors are content too, so this world has all kinds.
  const saved = await platform(
    await sessionToken(context),
    "PUT",
    "/users/me/embedding-providers/openai",
    { apiKey: "journeys-made-up-provider-key" },
  );
  expect(saved.status, saved.text).toBeLessThan(300);
  const chosen = await data(token, "PATCH", id, {
    embeddingModel: "openai/text-embedding-3-small",
    provenance: true,
  });
  expect(chosen.status, chosen.text).toBe(200);

  await page.goto(`/worlds/${id}/import/`);
  await page.getByRole("button", { name: "Paste text" }).click();
  await page.getByRole("button", { name: "Plain text" }).click();
  const text = "Zephyrine sails in January.\nThe physician is Quillon.";
  await page.getByRole("textbox").last().fill(text);
  await page.getByRole("button", { name: "Execute Import" }).click();
  await expect(page.getByText(/2 text chunks/)).toBeVisible();

  // A world with a new model is searched by meaning after a reindex.
  const indexed = await data(token, "POST", `${id}/reindex`);
  expect(indexed.json()).toMatchObject({ status: "completed" });

  // The word itself is not in the text.
  await page.goto(`/worlds/${id}/search/`);
  await page.getByPlaceholder(/^e\.g\. Find references/).fill("doctor");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(
    page.getByRole("cell", { name: "The physician is Quillon." }),
  ).toBeVisible();

  await page.goto(`/worlds/${id}/sparql/`);
  await runInEditor(page, `INSERT DATA { <urn:marisol> <urn:name> "Marisol" }`);
  await expect(page.getByText("Update Successful")).toBeVisible();
  await runInEditor(page, "SELECT ?name { <urn:marisol> <urn:name> ?name }");
  await expect(page.getByRole("cell", { name: "Marisol" })).toBeVisible();

  // No other journey writes these words into our database.
  const words = ["Zephyrine", "Quillon", "marisol"];
  const [{ uuid }] = databases;
  const theirs = await storedInCloudflare(email, uuid, id, words);
  expect(theirs.tables).toEqual(
    expect.arrayContaining(["chunks", "provenance", "quads"]),
  );
  expect(theirs.vectors).toBeGreaterThanOrEqual(3);
  expect(await storedByWazoo(id, words)).toEqual(NOTHING);
});

test("disconnecting stops the world and keeps its data for the next time", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);

  const [oldWorker] = (await inCloudflare(email)).workers;

  await disconnect(page);
  await expectRefusal(
    world,
    503,
    "SERVICE_UNAVAILABLE",
    "stored in a Cloudflare account that is disconnected",
  );
  const { uuid } = world.database;
  const kept = await storedInCloudflare(email, uuid, world.id, []);
  expect(kept.tables).toContain("quads");

  await connect(page, email, AGAIN);
  await expectFact(world);
  // The old Worker went with its key, and the database stayed.
  const { databases, workers } = await inCloudflare(email);
  expect(databases).toEqual([world.database]);
  expect(workers).toHaveLength(1);
  expect(workers).not.toContain(oldWorker);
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
  await expectRefusal(
    world,
    503,
    "SERVICE_UNAVAILABLE",
    "missing from the connected Cloudflare account",
  );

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
  await expectRefusal(lost, 404, "NOT_FOUND", "not found");

  const id = await createWorld(page, "A new start");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  await expectFact({ id, token });
  const { databases } = await inCloudflare(email);
  const fresh = databases.find(({ deleted }) => !deleted)!;
  const stored = await storedInCloudflare(email, fresh.uuid, id, []);
  expect(stored.tables).toContain("quads");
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
    const stored = await storedInCloudflare(email, uuid, id, []);
    expect(stored.tables).toContain("quads");
    expect(await storedByWazoo(id, [])).toEqual(NOTHING);
  }
  const token = await createToken(page, first, "Console");
  await sparql(token, first, FACT);
  expect((await storedByWazoo(first, [])).tables).toContain("quads");
  expect(await storedInCloudflare(email, uuid, first, [])).toEqual(NOTHING);
});

test("declining at Cloudflare leaves a new person as they were", async ({
  page,
  email,
}) => {
  await goToCloudflare(page, "Connect Cloudflare");
  await decline(page, email);

  const card = await openCard(page);
  await expect(card.getByText("Not connected", { exact: true })).toBeVisible();
  const id = await createWorld(page, "Stored by Wazoo");
  const token = await createToken(page, id, "Console");
  await sparql(token, id, FACT);
  expect((await storedByWazoo(id, [])).tables).toContain("quads");
});

test("declining to connect again leaves the account as it was", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);
  await disconnect(page);
  const before = await inCloudflare(email);
  expect(before.calls).toBeGreaterThan(0);

  await goToCloudflare(page, AGAIN);
  await decline(page, email);

  expect(await inCloudflare(email)).toEqual(before);
  const card = await openCard(page);
  await expect(card.getByText("Disconnected", { exact: true })).toBeVisible();
  await connect(page, email, AGAIN);
  await expectFact(world);
});
