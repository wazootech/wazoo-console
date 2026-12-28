import { data, importInto, platform, sessionToken } from "./support/api";
import {
  authorize,
  connect,
  goToCloudflare,
  makeWorkerOld,
  openCard,
  slowDownUpdates,
  workerVersion,
} from "./support/cloudflare";
import {
  expectFact,
  worldInCloudflare,
  worldWithFact,
} from "./support/cloudflare-world";
import { expect, test } from "./support/test";

// Cloudflare can run the old Worker for a moment after an update. A setup has to
// wait for the new one.

test("a slow update is finished when the page says so", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);
  const newest = await workerVersion(email);
  await makeWorkerOld(email);
  await slowDownUpdates(email);

  await connect(page, email, "Update");
  expect(await workerVersion(email)).toBe(newest);
  await expectFact(world);
  const card = await openCard(page);
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Update", exact: true }),
  ).toHaveCount(0);
});

test("search by meaning works right after it was allowed, also when Cloudflare is slow", async ({
  page,
  context,
  email,
}) => {
  await goToCloudflare(page, "Connect Cloudflare");
  await authorize(page, email, "vectorize.write");
  await expect(
    page.getByText("Your Cloudflare account is connected."),
  ).toBeVisible();
  const { id, token } = await worldWithFact(page);
  const saved = await platform(
    await sessionToken(context),
    "PUT",
    "/users/me/embedding-providers/openai",
    { apiKey: "journeys-made-up-provider-key" },
  );
  expect(saved.status, saved.text).toBeLessThan(300);
  await slowDownUpdates(email);

  await connect(page, email, "Allow search by meaning");
  const model = { embeddingModel: "openai/text-embedding-3-small" };
  const chosen = await data(token, "PATCH", id, model);
  expect(chosen.status, chosen.text).toBe(200);
  await importInto(token, id, "text/plain", "The physician is Quillon.");
  const indexed = await data(token, "POST", `${id}/reindex`);
  expect(indexed.json()).toMatchObject({ status: "completed" });
  const found = await data(token, "POST", `${id}/search`, { query: "doctor" });
  expect(found.json()).toMatchObject({ mode: "semantic" });
  expect(found.text).toContain("The physician is Quillon.");

  const card = await openCard(page);
  await expect(
    card.getByRole("button", { name: "Allow search by meaning" }),
  ).toHaveCount(0);
});
