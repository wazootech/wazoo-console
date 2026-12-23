import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { CloudflareConnection } from "../src/lib/cloudflare/connection";
import { sessionCookies } from "./session-cookies";

// A stand-in for the platform API's Cloudflare endpoints (wazoo-api#250) and
// for Cloudflare's own page. No credentials or network are needed.

export const SIGN_IN_URL = "https://dash.cloudflare.com/oauth2/auth?state=e2e";

export const DATABASE_ID = "11111111-2222-4333-8444-555555555555";

const NEVER: CloudflareConnection = {
  state: "NOT_CONNECTED",
  problem: null,
  accountId: null,
  accountName: null,
  resources: null,
  worldCount: 0,
  searchByMeaning: false,
  updateAvailable: false,
  databaseBytes: null,
};

const CONNECTED: CloudflareConnection = {
  ...NEVER,
  state: "CONNECTED",
  accountId: "0123456789abcdef0123456789abcdef",
  accountName: "Ada's account",
  resources: {
    databaseName: "wazoo-worlds",
    databaseId: DATABASE_ID,
    workerNames: ["wazoo-gateway"],
    indexName: "wazoo-vectors",
  },
  worldCount: 3,
  searchByMeaning: true,
  databaseBytes: 2_500_000,
};

/** connection is a connected account, changed by `changes`. */
/** connection is a connected account, changed by `changes`. */
export const connection = (
  changes: Partial<CloudflareConnection> = {},
): CloudflareConnection => ({
  ...(changes.state === "NOT_CONNECTED" ? NEVER : CONNECTED),
  ...changes,
});

export const problem = (code: string) => ({ code, message: "From the API" });

/** Answer is one response of the API. */
export interface Answer {
  status?: number;
  json: object;
}

export const failure = (status: number, code: string, more = {}): Answer => ({
  status,
  json: { error: { code, message: "From the API", ...more } },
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
          uid: "usr_e2e_cloudflare",
          email: "cloudflare-e2e@example.com",
          displayName: "Cloudflare E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.route("https://dash.cloudflare.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Cloudflare's page" }),
  );
}

/** Served is one endpoint: what it got, and what it answers from now on. */
export interface Served {
  sent: unknown[];
  answer: Answer;
}

/** serve answers `method` on `path`. Change `answer` to change the answer. */
export async function serve(
  page: Page,
  method: "GET" | "POST" | "DELETE",
  path: "" | "/sign-in" | "/recheck" | "/finish" | "/start-empty",
  answer: Answer,
): Promise<Served> {
  const served: Served = { sent: [], answer };
  await page.route(
    (url) =>
      url.pathname.replace(/\/$/, "") === `/v1/users/me/cloudflare${path}`,
    (route) => {
      if (route.request().method() !== method) return route.fallback();
      served.sent.push(route.request().postDataJSON());
      return route.fulfill(served.answer);
    },
  );
  return served;
}

/** answerWith is the answer that holds a connection. */
export const answerWith = (
  changes: Partial<CloudflareConnection> = {},
): Answer => ({ json: { connection: connection(changes) } });

export const CARD = "[aria-labelledby=cloudflare-card-title]";

/** cardOf is the Cloudflare card. */
export const cardOf = (page: Page) => page.locator(CARD);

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
