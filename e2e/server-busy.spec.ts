import { expect, test, type Page, type Route } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// Hermetic: both APIs are mocked and no credentials are needed. A busy Worlds
// API answers 503 SERVER_BUSY before running the query, so the console sends
// it once more after Retry-After. Nothing else is retried.

const WORLD_ID = "w_00000000000000000000000005";
const WORLD_TOKEN = "wzw_e2e_busy_token";

const BUSY = {
  status: 503,
  headers: { "Retry-After": "1" },
  json: { error: { code: "SERVER_BUSY", message: "The server is busy." } },
};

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
          uid: "usr_e2e_busy",
          email: "busy-e2e@example.com",
          displayName: "Busy E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.route(`**/v1/worlds/${WORLD_ID}`, (route) =>
    route.fulfill({
      json: {
        world: {
          uid: WORLD_ID,
          id: WORLD_ID,
          displayName: "Busy world",
          state: "ACTIVE",
          region: "auto",
          backend: "d1",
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

type Reply = Parameters<Route["fulfill"]>[0];

/** Mocks the world's SPARQL route with the given replies, in order. */
async function mockSparql(page: Page, replies: Reply[]) {
  const bodies: string[] = [];
  await page.route(
    (url) => url.pathname === `/worlds/${WORLD_ID}/sparql`,
    async (route: Route) => {
      const request = route.request();
      if (request.headers().authorization !== `Bearer ${WORLD_TOKEN}`) {
        return route.fallback(); // the console's own page
      }
      bodies.push(request.postData() ?? "");
      return route.fulfill(replies.shift() ?? { status: 500, json: {} });
    },
  );
  return bodies;
}

async function runQuery(page: Page) {
  await page.goto(`/worlds/${WORLD_ID}/sparql`);
  await page.getByRole("button", { name: "Execute Query" }).click();
}

test("a busy server's query is sent once more", async ({ page }) => {
  await signIn(page);
  const bodies = await mockSparql(page, [BUSY, { json: { boolean: true } }]);
  await runQuery(page);
  await expect(page.getByText("TRUE", { exact: true })).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toBe(bodies[0]);
});

test("a second SERVER_BUSY shows its error", async ({ page }) => {
  await signIn(page);
  const bodies = await mockSparql(page, [BUSY, BUSY, { json: {} }]);
  await runQuery(page);
  await expect(page.getByText("The server is busy.")).toBeVisible();
  expect(bodies).toHaveLength(2);
});

test("another 503 is not retried", async ({ page }) => {
  await signIn(page);
  const down = {
    status: 503,
    json: { error: { code: "UNAVAILABLE", message: "Down for a moment." } },
  };
  const bodies = await mockSparql(page, [down, { json: { boolean: true } }]);
  await runQuery(page);
  await expect(page.getByText("Down for a moment.")).toBeVisible();
  expect(bodies).toHaveLength(1);
});
