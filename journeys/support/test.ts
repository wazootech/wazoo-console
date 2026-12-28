import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { root, urls } from "../harness/config";
import { getOutbound, newEmail } from "./control";

export { expect };

/** createWorkosUser gives a person a WorkOS login, but no Wazoo account. */
export async function createWorkosUser(email: string, emailVerified = true) {
  const response = await fetch(`${urls.workos}/user_management/users`, {
    method: "POST",
    headers: {
      Authorization: "Bearer sk_test_default",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, email_verified: emailVerified }),
  });
  expect(response.status).toBe(201);
}

/** workosUsers lists the WorkOS logins with this address. */
export async function workosUsers(email: string): Promise<unknown[]> {
  const query = new URLSearchParams({ email });
  const response = await fetch(
    `${urls.workos}/user_management/users?${query}`,
    { headers: { Authorization: "Bearer sk_test_default" } },
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: unknown[] }).data;
}

/** submitWorkosLogin fills in the WorkOS emulator's hosted sign-in page. */
export async function submitWorkosLogin(page: Page, email: string) {
  await page.waitForURL(`${urls.workos}/**`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Continue" }).click();
}

/**
 * openWorkosLogin confirms the person's age and country and opens the WorkOS
 * page, with the request the sign-in page makes. That page has its own journeys.
 */
export async function openWorkosLogin(page: Page, country = "US") {
  // The browser sends it, on a connection of this test. page.request reuses the
  // previous test's connection, which the console closes after 5 idle seconds.
  await page.goto("/favicon.svg"); // The smallest page of the console.
  const url = await page.evaluate(async (country) => {
    const response = await fetch("/api/auth/sign-in/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ageConfirmed: true, country }),
    });
    if (!response.ok) throw new Error(`Sign-in answered ${response.status}`);
    return ((await response.json()) as { url: string }).url;
  }, country);
  await page.goto(url);
}

/** signIn takes a person through WorkOS to their list of worlds. */
export async function signIn(page: Page, email: string) {
  await openWorkosLogin(page);
  await submitWorkosLogin(page, email);
  await page.waitForURL("**/worlds/");
  await expect(page.getByRole("heading", { name: "Worlds" })).toBeVisible();
}

/** The SPARQL editor's CDN copy, answered from node_modules. */
const MONACO = /^https:\/\/cdn\.jsdelivr\.net\/npm\/monaco-editor@[^/]+\//;
/** Cloudflare's page, answered by the stand-in. */
const CLOUDFLARE_SIGN_IN = "https://dash.cloudflare.com/oauth2/auth?";
const LOCAL = new Set(["localhost", "127.0.0.1"]);

interface Fixtures {
  /** The address of a person who is signed in on `page`. */
  email: string;
}

/**
 * test keeps the browser on this machine, and fails if a Worker tried to reach
 * a service that the stack doesn't stand in for.
 */
export const test = base.extend<Fixtures>({
  context: async ({ context }, provide) => {
    await context.route(
      (url) => !LOCAL.has(url.hostname),
      async (route) => {
        const url = route.request().url();
        if (url.startsWith(CLOUDFLARE_SIGN_IN)) {
          const page = `${urls.control}/cloudflare-sign-in${new URL(url).search}`;
          return route.fulfill({ response: await route.fetch({ url: page }) });
        }
        return MONACO.test(url)
          ? route.fulfill({
              path: join(
                root,
                "node_modules/monaco-editor",
                url.replace(MONACO, ""),
              ),
            })
          : route.abort();
      },
    );
    await provide(context);
    expect((await getOutbound()).refused).toEqual([]);
  },
  email: async ({ page }, provide) => {
    const email = await newEmail();
    await createWorkosUser(email);
    await signIn(page, email);
    await provide(email);
  },
});
