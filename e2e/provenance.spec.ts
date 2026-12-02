import { expect, test, type Page, type Route } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// Hermetic: the data plane is mocked and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000003";
const WORLD_TOKEN = "wzw_e2e_provenance_token";
const ALICE = "https://example.org/user/alice";

const NAME_FACT = {
  factId: "q2.name",
  subject: ALICE,
  predicate: "https://schema.org/givenName",
  object: "Alice",
};
const RECORDS = [
  {
    ...NAME_FACT,
    type: "write",
    time: "2026-12-02T10:00:00.000Z",
    writerKeyId: "key-support",
    writerName: "Support agent",
    source: "crm-feed",
    replacesFactId: "q2.older",
  },
  {
    ...NAME_FACT,
    factId: "q2.age",
    predicate: "https://schema.org/age",
    object: "42",
  },
];

async function signIn(page: Page) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        token: "e2e-platform-token",
        user: {
          uid: "usr_e2e_provenance",
          email: "provenance-e2e@example.com",
          displayName: "Provenance E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.addInitScript(
    ({ worldId, token }) => {
      localStorage.setItem(
        `wazoo_world_tokens_${worldId}`,
        JSON.stringify([{ name: "E2E token", token }]),
      );
    },
    { worldId: WORLD_ID, token: WORLD_TOKEN },
  );
}

/** Mocks one world whose setting really changes; returns the lookups it got. */
async function mockWorld(
  page: Page,
  world: { on: boolean; canWrite: boolean },
) {
  const lookups: unknown[] = [];
  const isDataPlane = (url: URL) =>
    !url.pathname.startsWith("/v1/") &&
    url.pathname.startsWith(`/worlds/${WORLD_ID}`);
  await page.route(isDataPlane, async (route: Route) => {
    const request = route.request();
    if (request.headers().authorization !== `Bearer ${WORLD_TOKEN}`) {
      return route.fallback(); // the console's own page
    }
    const { pathname } = new URL(request.url());
    if (pathname.endsWith("/provenance")) {
      lookups.push(request.postDataJSON());
      return route.fulfill({ json: { records: RECORDS } });
    }
    if (pathname.endsWith("/search")) {
      const hit = {
        subject: ALICE,
        predicate: "p",
        content: "Alice",
        score: 1,
      };
      return route.fulfill({ json: { results: [hit], mode: "keyword" } });
    }
    if (pathname.endsWith("/sparql")) {
      return route.fulfill({ json: { results: { bindings: [] } } });
    }
    if (request.method() === "PATCH") {
      if (!world.canWrite) {
        const message = "This API key does not have the 'data:write' scope";
        return route.fulfill({
          status: 403,
          json: { error: { code: "FORBIDDEN", message } },
        });
      }
      world.on = request.postDataJSON().provenance;
    }
    return route.fulfill({ json: { id: WORLD_ID, provenance: world.on } });
  });
  return lookups;
}

test("turn recording on, look up a subject, turn it off", async ({ page }) => {
  await signIn(page);
  const world = { on: false, canWrite: true };
  const lookups = await mockWorld(page, world);
  await page.goto(`/worlds/${WORLD_ID}/provenance`);

  await expect(page.getByText("Off", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Subject")).toHaveCount(0);
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("On", { exact: true })).toBeVisible();
  expect(world.on).toBe(true);

  await page.getByLabel("Subject").fill(` <${ALICE}> `);
  await page.getByRole("button", { name: "Look up" }).click();

  const written = page.getByRole("row", { name: /givenName/ });
  await expect(written).toContainText("Replaced an earlier value");
  await expect(written).toContainText("Support agent");
  await expect(written).toContainText("key-support");
  await expect(written).toContainText("crm-feed");
  await expect(page.getByRole("row", { name: "schema.org/age" })).toContainText(
    "Not recorded",
  );
  expect(lookups).toEqual([{ subject: ALICE, limit: 100 }]);

  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
  await expect(written).toHaveCount(0);
});

test("a read-only token cannot turn recording on", async ({ page }) => {
  await signIn(page);
  await mockWorld(page, { on: false, canWrite: false });
  await page.goto(`/worlds/${WORLD_ID}/provenance`);

  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("'data:write' scope")).toBeVisible();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
});

test("a search result links to who wrote it", async ({ page }) => {
  await signIn(page);
  const lookups = await mockWorld(page, { on: true, canWrite: true });
  await page.goto(`/worlds/${WORLD_ID}/search`);

  await page.getByPlaceholder(/Find references/).fill("alice");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: `Inspect ${ALICE}` }).click();
  await page.getByRole("link", { name: "See who wrote this" }).click();

  await expect(page.getByLabel("Subject")).toHaveValue(ALICE);
  await expect(page.getByText("Support agent")).toBeVisible();
  expect(lookups).toEqual([{ subject: ALICE, limit: 100 }]);
});

test("a new world token keeps the name it was given", async ({ page }) => {
  await signIn(page);
  let body: unknown;
  await page.route(`**/v1/worlds/${WORLD_ID}/auth/tokens*`, (route) => {
    if (route.request().method() !== "POST") {
      return route.fulfill({ json: { tokens: [] } });
    }
    body = route.request().postDataJSON();
    const token = { uid: "key-new", name: "Support agent", token: "wzw_new" };
    return route.fulfill({ status: 201, json: { token } });
  });
  await page.goto(`/worlds/${WORLD_ID}/tokens`);

  await page.getByLabel("Token name").fill("Support agent");
  await page.getByRole("button", { name: "Create Token" }).click();
  await expect(page.getByText("New Token Created")).toBeVisible();
  expect(body).toEqual({ name: "Support agent" });
});
