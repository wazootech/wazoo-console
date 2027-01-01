import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { sessionCookies } from "./session-cookies";

/** Answer is one response of the API. */
export interface Answer {
  status?: number;
  json: object;
}

export const failure = (status: number, code: string): Answer => ({
  status,
  json: { error: { code, message: "From the API" } },
});

/** signIn opens a session whose other calls fail. */
export async function signIn(page: Page) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/v1/**", (route) =>
    route.fulfill(failure(503, "UNAVAILABLE")),
  );
  await page.route("**/health/", (route) =>
    route.fulfill({ json: { status: "ok" } }),
  );
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        user: {
          uid: "usr_e2e_stubbed",
          email: "stubbed-e2e@example.com",
          displayName: "Stubbed E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
}

/** expectAccessible runs axe on the part of the page that matches `part`. */
export async function expectAccessible(page: Page, part: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(part)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)]),
  ).toEqual([]);
}
