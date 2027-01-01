import type { Page } from "@playwright/test";
import type { Answer } from "./stubbed-session";

// Only made-up keys. The API is a stand-in, so no key leaves the browser.
export const KEY = "e2e-made-up-provider-key-Zq4w";
export const LIST = "/v1/users/me/embedding-providers";
export const CARD = "#embedding-keys";

/** credential is what the API tells about a saved key. */
export const credential = (changes = {}) => ({
  provider: "openai",
  status: "active",
  fingerprint: "3f9a1c2e",
  last4: "Zq4w",
  createTime: "2026-12-20T12:00:00.000Z",
  ...changes,
});
export const list = (...providers: object[]): Answer => ({
  json: { providers },
});

/** serveKeys answers the three calls. Change an answer to change the next. */
export async function serveKeys(page: Page, first: Answer) {
  const api = {
    list: first,
    put: { json: credential() } as Answer,
    remove: { status: 204, json: {} } as Answer,
    sent: [] as string[],
    bodies: [] as unknown[],
    /** Changes wait for this before they are answered. */
    ready: Promise.resolve(),
  };
  await page.route(
    (url) => url.pathname.startsWith(LIST),
    async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/\/$/, "");
      api.sent.push(`${request.method()} ${path.slice(LIST.length)}`.trim());
      if (request.method() === "GET") return route.fulfill(api.list);
      if (request.method() === "PUT") api.bodies.push(request.postDataJSON());
      await api.ready;
      if (request.method() === "DELETE") {
        return api.remove.status === 204
          ? route.fulfill({ status: 204 })
          : route.fulfill(api.remove);
      }
      return route.fulfill(api.put);
    },
  );
  return api;
}

/** cardOf is the section about the keys. */
export const cardOf = (page: Page) => page.locator(CARD);
/** openai is the part of it about the OpenAI key. */
export const openai = (page: Page) =>
  cardOf(page).getByRole("region", { name: "OpenAI", exact: true });
