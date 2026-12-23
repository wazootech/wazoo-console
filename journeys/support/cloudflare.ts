import type { Page } from "@playwright/test";
import type { Database } from "../harness/cloudflare-account";
import { call, sql } from "./control";
import { expect } from "./test";

/** The Cloudflare account that a person signs in to. No other test uses it. */
export const accountOf = (email: string) => `account of ${email}`;

/** card is the part of the settings about the person's Cloudflare account. */
export const card = (page: Page) => page.locator("#cloudflare");

export async function openCard(page: Page) {
  await page.goto("/settings/");
  await expect(card(page)).toBeVisible();
  return card(page);
}

/** goToCloudflare leaves the settings for Cloudflare's sign-in page. */
export async function goToCloudflare(page: Page, button: string | RegExp) {
  const settings = await openCard(page);
  await settings.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("button", { name: "Continue to Cloudflare" }).click();
  await expect(
    page.getByRole("heading", { name: "Fake Cloudflare" }),
  ).toBeVisible();
}

/** authorize signs in to Cloudflare there, and lets Wazoo in. */
export async function authorize(page: Page, email: string) {
  await page.getByLabel("Account").fill(accountOf(email));
  await page.getByRole("button", { name: "Authorize" }).click();
  await page.waitForURL("**/cloudflare/callback/**");
}

/** connect connects the person's Cloudflare account and waits until it works. */
export async function connect(
  page: Page,
  email: string,
  button: string | RegExp = "Connect Cloudflare",
) {
  await goToCloudflare(page, button);
  await authorize(page, email);
  await expect(
    page.getByText("Your Cloudflare account is connected."),
  ).toBeVisible();
}

/** inCloudflare returns what is in the person's Cloudflare account. */
export const inCloudflare = (email: string) =>
  call<{ databases: Database[]; openSignIns: number; workers: string[] }>(
    "POST",
    "/cloudflare-account",
    { account: accountOf(email) },
  );

/** setDeleted deletes a database in Cloudflare, or restores it. */
export const setDeleted = (email: string, uuid: string, deleted: boolean) =>
  call("POST", "/cloudflare-delete", {
    account: accountOf(email),
    uuid,
    deleted,
  });

const COUNT = `SELECT (SELECT count(*) FROM quads WHERE world_id = ?1) AS facts,
  (SELECT count(*) FROM chunks WHERE world_id = ?1) AS texts`;

type Stored = { facts: number; texts: number };

/** storedByWazoo counts what our own database has of a world. */
export async function storedByWazoo(world: string) {
  // The tables are made with the first world that needs them.
  const tables = await sql(
    "worlds-api",
    "SELECT 1 FROM sqlite_master WHERE name IN ('quads', 'chunks')",
  );
  if (tables.length < 2) return { facts: 0, texts: 0 };
  return (await sql<Stored>("worlds-api", COUNT, world))[0];
}

/** storedInCloudflare counts what the person's database has of a world. */
export async function storedInCloudflare(
  email: string,
  uuid: string,
  world: string,
) {
  const [counts] = await call<Stored[]>("POST", "/cloudflare-sql", {
    account: accountOf(email),
    uuid,
    sql: COUNT,
    params: [world],
  });
  return counts;
}
