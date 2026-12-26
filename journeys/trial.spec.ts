import {
  data,
  importInto,
  platform,
  sessionToken,
  sparql,
} from "./support/api";
import {
  accountOf,
  authorize,
  connect,
  goToCloudflare,
  makeWorkerOld,
  openCard,
  workerVersion,
} from "./support/cloudflare";
import {
  expectFact,
  FACT,
  worldInCloudflare,
  worldWithFact,
} from "./support/cloudflare-world";
import { call, sql } from "./support/control";
import { expect, test } from "./support/test";
import { createToken, createWorld } from "./support/worlds";

const slow = (email: string) =>
  call("POST", "/trial-slow", { account: accountOf(email) });

for (const cloudflare of [false, true]) {
  test(`trial: a world deleted with its own token makes room (own Cloudflare: ${cloudflare})`, async ({
    page,
    context,
    email,
  }) => {
    if (cloudflare) await connect(page, email);
    else {
      await sql(
        "wazoo-api",
        "UPDATE users SET create_time = '2100-01-02T00:00:00.000Z' WHERE email = ?",
        email,
      );
    }
    const world = await worldWithFact(page);
    const gone = await data(world.token, "DELETE", world.id);
    expect(gone.status, gone.text).toBe(204);
    await page.goto("/worlds/");
    await expect(page.getByText("No Worlds yet.")).toBeVisible();
    const session = await sessionToken(context);
    const read = await platform(session, "GET", `/worlds/${world.id}`);
    expect(read.text).toContain("DELETED");

    const next = await createWorld(page, "Next world");
    const nextToken = await createToken(page, next, "Console");
    await sparql(nextToken, next, FACT);
    const back = await platform(
      session,
      "POST",
      `/worlds/${world.id}/undelete`,
    );
    expect(back.status, back.text).toBe(cloudflare ? 200 : 429);
    if (cloudflare) {
      const token = await createToken(page, world.id, "After restore");
      await expectFact({ id: world.id, token });
    }
  });
}

test("trial: facts with vectors go to the person's Cloudflare in pieces", async ({
  page,
  context,
  email,
}) => {
  const { id, token } = await worldInCloudflare(page, email);
  const saved = await platform(
    await sessionToken(context),
    "PUT",
    "/users/me/embedding-providers/openai",
    { apiKey: "journeys-made-up-provider-key" },
  );
  expect(saved.status, saved.text).toBeLessThan(300);
  const model = { embeddingModel: "openai/text-embedding-3-small" };
  expect((await data(token, "PATCH", id, model)).status).toBe(200);
  const indexed = await data(token, "POST", `${id}/reindex`);
  expect(indexed.json()).toMatchObject({ status: "completed" });

  const asked = () =>
    call<string[]>("POST", "/trial-asked", { account: accountOf(email) });
  const before = (await asked()).length;
  const facts = Array.from(
    { length: 10 },
    (_, n) =>
      `<urn:p${n}> <urn:note> "The physician number ${n} is Quillon." .`,
  ).join("\n");
  const imported = await importInto(token, id, "application/n-triples", facts);
  expect(imported.quads).toBe(10);
  const paths = (await asked()).slice(before);
  console.log("TRIAL PATHS", paths.map((p) => p.slice(0, 30)).join(" "));
  expect(paths.some((path) => path.startsWith("/v1/transfers/"))).toBe(true);
  const found = await data(token, "POST", `${id}/search`, { query: "doctor" });
  expect(found.json()).toMatchObject({ mode: "semantic" });
  expect(found.text).toContain("Quillon");
});

test("trial: an update while the old Worker still answers for 5 seconds", async ({
  page,
  email,
}) => {
  const world = await worldInCloudflare(page, email);
  const newest = await workerVersion(email);
  await makeWorkerOld(email);
  await slow(email);
  await connect(page, email, "Update");
  await expect.poll(() => workerVersion(email)).toBe(newest);
  await expectFact(world);
  const card = await openCard(page);
  await expect(card.getByText("Connected", { exact: true })).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Update", exact: true }),
  ).toHaveCount(0);
});

test("trial: allowing the index while the old Worker still answers for 5 seconds", async ({
  page,
  context,
  email,
}) => {
  await goToCloudflare(page, "Connect Cloudflare");
  await authorize(page, email, "vectorize.write");
  await expect(
    page.getByText("Your Cloudflare account is connected."),
  ).toBeVisible();
  await slow(email);
  await connect(page, email, "Allow search by meaning");
  await page.waitForTimeout(6_000);
  const { id, token } = await worldWithFact(page);
  await platform(
    await sessionToken(context),
    "PUT",
    "/users/me/embedding-providers/openai",
    { apiKey: "journeys-made-up-provider-key" },
  );
  const model = { embeddingModel: "openai/text-embedding-3-small" };
  const chosen = await data(token, "PATCH", id, model);
  await importInto(token, id, "text/plain", "The physician is Quillon.");
  const indexed = await data(token, "POST", `${id}/reindex`);
  const found = await data(token, "POST", `${id}/search`, { query: "doctor" });
  console.log("TRIAL SLOW", chosen.text, indexed.text, found.text);
  expect.soft(found.json()).toMatchObject({ mode: "semantic" });
  const card = await openCard(page);
  await expect(
    card.getByText("Vectorize index", { exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Allow search by meaning" }),
  ).toHaveCount(0);
});
