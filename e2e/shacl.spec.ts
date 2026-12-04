import { expect, test, type Page, type Route } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// Hermetic: both APIs are mocked and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000004";
const WORLD_TOKEN = "wzw_e2e_shacl_token";

const REFUSED = {
  error: {
    code: "SHACL_VIOLATION",
    message: "The write breaks the world's shapes.",
    violationCount: 22,
    violations: [
      {
        focusNode: "http://example.org/Agent2",
        path: "http://example.org/name",
        constraint: "MinCount",
        message: "An agent needs a name.",
      },
      {
        focusNode: "http://example.org/Agent3",
        path: "http://example.org/age",
        value: "old",
        constraint: "Datatype",
        message: "An age is a number.",
      },
    ],
  },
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
          uid: "usr_e2e_shacl",
          email: "shacl-e2e@example.com",
          displayName: "SHACL E2E",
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
          displayName: "SHACL world",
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

/** Mocks one world in the Worlds API that refuses every write while it checks. */
async function mockWorld(page: Page, world: { shacl: boolean }) {
  const patches: unknown[] = [];
  const isDataPlane = (url: URL) =>
    !url.pathname.startsWith("/v1/") &&
    url.pathname.startsWith(`/worlds/${WORLD_ID}`);
  await page.route(isDataPlane, async (route: Route) => {
    const request = route.request();
    if (request.headers().authorization !== `Bearer ${WORLD_TOKEN}`) {
      return route.fallback(); // the console's own page
    }
    const { pathname } = new URL(request.url());
    if (/\/(sparql|import)$/.test(pathname)) {
      return route.fulfill({ status: 422, json: REFUSED });
    }
    if (request.method() === "PATCH") {
      patches.push(request.postDataJSON());
      world.shacl = request.postDataJSON().shacl;
    }
    return route.fulfill({ json: { id: WORLD_ID, shacl: world.shacl } });
  });
  return patches;
}

async function expectViolations(page: Page) {
  await expect(page.getByText("Nothing was saved")).toContainText("22");
  const nameless = page.getByRole("listitem").filter({ hasText: "Agent2" });
  await expect(nameless).toContainText("An agent needs a name.");
  await expect(nameless).toContainText("http://example.org/name");
  await expect(nameless).not.toContainText("Found");
  const aged = page.getByRole("listitem").filter({ hasText: "Agent3" });
  await expect(aged).toContainText("Found: old");
  await expect(page.getByText("And 20 more")).toBeVisible();
}

test("a refused SPARQL update lists its violations", async ({ page }) => {
  await signIn(page);
  await mockWorld(page, { shacl: true });
  await page.goto(`/worlds/${WORLD_ID}/sparql`);
  await page.getByRole("button", { name: "Execute Query" }).click();
  await expectViolations(page);
});

test("a refused import lists its violations and keeps the text", async ({
  page,
}) => {
  await signIn(page);
  await mockWorld(page, { shacl: true });
  await page.goto(`/worlds/${WORLD_ID}/import`);
  await page.getByRole("button", { name: "Paste text" }).click();
  const text = '[{"subject":"a","predicate":"b","object":"c"}]';
  await page.getByRole("textbox").last().fill(text);
  await page.getByRole("button", { name: "Execute Import" }).click();
  await expectViolations(page);
  await expect(page.getByRole("textbox").last()).toHaveValue(text);
});

test("turn the checks off and on again", async ({ page }) => {
  await signIn(page);
  const patches = await mockWorld(page, { shacl: true });
  await page.goto(`/worlds/${WORLD_ID}`);

  await expect(page.getByText("On", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("On", { exact: true })).toBeVisible();
  expect(patches).toEqual([{ shacl: false }, { shacl: true }]);
});
