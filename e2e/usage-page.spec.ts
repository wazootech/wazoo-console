import { expect, test, type Page, type Route } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// The usage page has to tell three things apart: what was used, that nothing
// was recorded, and that usage can't be loaded. Hermetic: the API is mocked
// and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000017";
const UNAVAILABLE = "Usage can't be loaded right now. Try again in a minute.";
const EMPTY =
  "No usage recorded in the last 30 days. Activity from before recording began isn't included.";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};
const TOTAL = [
  { metric: "REQUESTS", quantity: 1204 },
  { metric: "SPARQL_RUNS", quantity: 310 },
  { metric: "QUADS_IMPORTED", quantity: 5200 },
  { metric: "QUADS_EXPORTED", quantity: 0 },
  { metric: "EMBEDDING_TOKENS", quantity: 77 },
];
const NO_LIMITS = { state: "OK", usagePercent: 0, limits: [] };

function usage(total: typeof TOTAL, quota: object = NO_LIMITS) {
  return (route: Route) =>
    route.fulfill({
      headers: cors,
      json: {
        usage: { world: `worlds/${WORLD_ID}`, total, events: [] },
        quota,
      },
    });
}

/** Opens the page with the usage call answered by `answer`; returns the URLs it asked for. */
async function openUsage(page: Page, answer: (route: Route) => Promise<void>) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  const asked: URL[] = [];
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        token: "e2e-platform-token",
        user: {
          uid: "usr_e2e_usage",
          email: "usage-e2e@example.com",
          displayName: "Usage E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.route("https://api.wazoo.dev/**", (route) => route.abort());
  await page.route(`**/v1/worlds/${WORLD_ID}/usage*`, (route) => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: cors });
    }
    asked.push(new URL(route.request().url()));
    return answer(route);
  });
  await page.goto(`/worlds/${WORLD_ID}/usage`);
  return asked;
}

/** The row that shows `name` and nothing but `value` beside it. */
async function expectRow(page: Page, name: string, value: string) {
  const row = page.getByText(name, { exact: true }).locator("..");
  await expect(row).toHaveText(`${name}${value}`);
}

async function expectOnlyError(page: Page, message: string) {
  await expect(
    page.getByRole("alert").filter({ hasText: message }),
  ).toBeVisible();
  await expect(page.getByText("Metrics", { exact: true })).toHaveCount(0);
  await expect(page.getByText(EMPTY)).toHaveCount(0);
}

test("usage has readable names, and unknown metrics keep theirs", async ({
  page,
}) => {
  await openUsage(page, usage(TOTAL));
  await expectRow(page, "Requests", "1,204");
  await expectRow(page, "SPARQL runs", "310");
  await expectRow(page, "Quads imported", "5,200");
  await expectRow(page, "Quads exported", "0");
  await expectRow(page, "EMBEDDING_TOKENS", "77");
  await expect(
    page.getByText(
      "Last 30 days (UTC). New activity can take a minute to appear.",
    ),
  ).toBeVisible();
  await expect(page.getByText(EMPTY)).toHaveCount(0);
});

test("limits use the same names", async ({ page }) => {
  const limit = { metric: "REQUESTS", quantity: 850, limitQuantity: 1000 };
  await openUsage(
    page,
    usage([], {
      state: "WARN",
      usagePercent: 85,
      limits: [{ ...limit, usagePercent: 85 }],
    }),
  );
  await expectRow(page, "Requests", "850 / 1,000 (85%)");
  await expect(
    page.getByText("This world is approaching one or more usage limits."),
  ).toBeVisible();
});

test("a world without recorded usage says so", async ({ page }) => {
  await openUsage(page, usage([]));
  await expect(page.getByText(EMPTY)).toBeVisible();
  await expect(page.getByText(/Last 30 days \(UTC\)/)).toHaveCount(0);
  await expect(page.getByText("0", { exact: true })).toHaveCount(0);
});

const failures: Array<[string, (route: Route) => Promise<void>]> = [
  [
    "a 502 USAGE_UNAVAILABLE",
    (route) =>
      route.fulfill({
        status: 502,
        headers: cors,
        json: {
          error: { code: "USAGE_UNAVAILABLE", message: "Upstream said no" },
        },
      }),
  ],
  [
    "a 502 without a body",
    (route) => route.fulfill({ status: 502, headers: cors }),
  ],
  ["a failed connection", (route) => route.abort("connectionrefused")],
  [
    "a 200 without usage",
    (route) => route.fulfill({ status: 200, headers: cors, json: {} }),
  ],
];
for (const [name, answer] of failures) {
  test(`${name} is an error, not empty usage`, async ({ page }) => {
    await openUsage(page, answer);
    await expectOnlyError(page, UNAVAILABLE);
  });
}

test("a refusal keeps the reason the API gives", async ({ page }) => {
  await openUsage(page, (route) =>
    route.fulfill({
      status: 404,
      headers: cors,
      json: { error: { code: "NOT_FOUND", message: "World not found" } },
    }),
  );
  await expectOnlyError(page, "World not found");
});

test.describe("west of UTC", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("asks for the last 30 UTC days", async ({ page }) => {
    // Still February 28 in Los Angeles.
    await page.clock.setFixedTime(new Date("2026-03-01T00:30:00Z"));
    const asked = await openUsage(page, usage(TOTAL));
    await expectRow(page, "Requests", "1,204");
    expect(asked.length).toBeGreaterThan(0);
    for (const url of asked) {
      expect(Object.fromEntries(url.searchParams)).toEqual({
        from: "2026-01-31",
      });
    }
  });
});

test.describe("in Spanish", () => {
  test.use({ locale: "es-ES" });

  test("names the metrics", async ({ page }) => {
    await openUsage(page, usage(TOTAL));
    await expectRow(page, "Solicitudes", "1204");
    await expectRow(page, "Ejecuciones de SPARQL", "310");
    await expectRow(page, "Cuádruplas importadas", "5200");
    await expectRow(page, "Cuádruplas exportadas", "0");
    await expect(
      page.getByText(
        "Últimos 30 días (UTC). La actividad nueva puede tardar un minuto en aparecer.",
      ),
    ).toBeVisible();
  });

  test("says that nothing was recorded", async ({ page }) => {
    await openUsage(page, usage([]));
    await expect(
      page.getByText(
        "No hay uso registrado en los últimos 30 días. No se incluye la actividad anterior al inicio del registro de uso.",
      ),
    ).toBeVisible();
  });

  test("says that usage can't be loaded", async ({ page }) => {
    await openUsage(page, (route) => route.abort());
    await expect(
      page.getByText(
        "No se puede cargar el uso ahora. Inténtalo de nuevo en un minuto.",
      ),
    ).toBeVisible();
  });
});
