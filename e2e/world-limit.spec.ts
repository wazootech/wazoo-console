import { test, expect, type Page } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// The create-world dialog when the account has no room for another world. The
// API is mocked, once as it answers now and once as it did before it sent the
// number.
async function createAtLimit(page: Page, limitQuantity?: number) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies(sessionCookies(baseURL, "e2e-platform-token"));
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        user: {
          uid: "usr_e2e_limit",
          email: "limit-e2e@example.com",
          displayName: "Limit E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.route("**/v1/worlds", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { worlds: [] } })
      : route.fulfill({
          status: 429,
          json: {
            error: { code: "RESOURCE_EXHAUSTED", message: "From the API" },
            quota: {
              state: "THROTTLED",
              reason: "MAX_WORLDS_EXCEEDED",
              usagePercent: 100,
              limitQuantity,
            },
          },
        }),
  );
  await page.goto("/worlds");
  await page
    .getByRole("button", {
      name: /Create your first World|Crea tu primer mundo/,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#displayName").fill("One more");
  await dialog.locator("button[type=submit]").click();
  return dialog.getByRole("alert");
}

test("says how many worlds the account can have", async ({ page }) => {
  const alert = await createAtLimit(page, 1);
  await expect(alert).toContainText("Your account can have 1 world.");
  await expect(alert).not.toContainText("Database capacity");
});

test("leaves the number out when the API does not send it", async ({
  page,
}) => {
  const alert = await createAtLimit(page);
  await expect(alert).toContainText("Your account can't have more worlds.");
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("says how many worlds the account can have", async ({ page }) => {
    await expect(await createAtLimit(page, 1)).toContainText(
      "Tu cuenta puede tener 1 mundo.",
    );
    await expect(await createAtLimit(page, 10)).toContainText(
      "Tu cuenta puede tener 10 mundos.",
    );
  });
});
