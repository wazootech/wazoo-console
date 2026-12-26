import type { Page } from "@playwright/test";
import {
  authorize,
  connect,
  goToCloudflare,
  inCloudflare,
  makeWorkerOld,
  openCard,
  workerVersion,
  type Permission,
} from "./support/cloudflare";
import {
  expectFact,
  worldInCloudflare,
  worldWithFact,
} from "./support/cloudflare-world";
import { storedInCloudflare } from "./support/storage";
import { expect, test } from "./support/test";

/** Comes back from Cloudflare without a permission that Wazoo needs. */
async function expectMissing(page: Page, email: string, one: Permission) {
  await authorize(page, email, one);
  await expect(
    page.getByText("A permission that Wazoo needs is missing."),
  ).toBeVisible();
  const { openSignIns } = await inCloudflare(email);
  expect(openSignIns, "Wazoo gave its access up").toBe(0);
}

for (const permission of ["d1.write", "workers-scripts.admin"] as const) {
  test(`without ${permission}, nothing is set up until the person allows it`, async ({
    page,
    email,
  }) => {
    await goToCloudflare(page, "Connect Cloudflare");
    await expectMissing(page, email, permission);
    const nothing = { databases: [], workers: [], indexes: [], calls: 0 };
    expect(await inCloudflare(email)).toMatchObject(nothing);

    // The page itself offers the way out.
    await page
      .getByRole("button", { name: "Sign in to Cloudflare again" })
      .click();
    await authorize(page, email);
    await expect(
      page.getByText("Your Cloudflare account is connected."),
    ).toBeVisible();
    const world = await worldWithFact(page);
    const [{ uuid }] = (await inCloudflare(email)).databases;
    const stored = await storedInCloudflare(email, uuid, world.id, []);
    expect(stored.tables).toContain("quads");
  });
}

test("the search index can be left out, and allowed later", async ({
  page,
  email,
}) => {
  await goToCloudflare(page, "Connect Cloudflare");
  await authorize(page, email, "vectorize.write");
  await expect(
    page.getByText("Your Cloudflare account is connected."),
  ).toBeVisible();
  const world = await worldWithFact(page);
  const before = await inCloudflare(email);
  expect(before.indexes).toEqual([]);

  await connect(page, email, "Allow search by meaning");
  const { databases, workers, indexes } = await inCloudflare(email);
  expect(indexes).toHaveLength(1);
  expect({ databases, workers }).toEqual({
    databases: before.databases,
    workers: before.workers,
  });
  await expectFact(world);
  const card = await openCard(page);
  await expect(
    card.getByText("Vectorize index", { exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Allow search by meaning" }),
  ).toHaveCount(0);
});

test("an update replaces the Worker, and keeps the worlds", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);
  const newest = await workerVersion(email);
  const update = { name: "Update", exact: true };
  let card = await openCard(page);
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", update)).toHaveCount(0);

  const old = await makeWorkerOld(email);
  expect(await workerVersion(email)).toBe(old);
  const before = await inCloudflare(email);
  await expectFact(world);

  // A missing permission stops the update, not the worlds.
  await goToCloudflare(page, "Update");
  await expectMissing(page, email, "workers-scripts.admin");
  expect(await inCloudflare(email)).toEqual(before);
  expect(await workerVersion(email)).toBe(old);
  await expectFact(world);

  await connect(page, email, "Update");
  expect(await workerVersion(email)).toBe(newest);
  const { databases, workers, openSignIns } = await inCloudflare(email);
  expect(databases).toEqual([world.database]);
  expect(workers).toEqual(before.workers);
  expect(openSignIns, "Wazoo gave its access up").toBe(0);
  await expectFact(world);
  card = await openCard(page);
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", update)).toHaveCount(0);
});
