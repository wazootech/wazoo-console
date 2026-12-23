import type { Page } from "@playwright/test";
import type { Database } from "../harness/cloudflare-account";
import { call } from "./control";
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
  call<{
    databases: Database[];
    openSignIns: number;
    workers: string[];
    calls: number;
  }>("POST", "/cloudflare-account", { account: accountOf(email) });

/** setDeleted deletes a database in Cloudflare, or restores it. */
export const setDeleted = (email: string, uuid: string, deleted: boolean) =>
  call("POST", "/cloudflare-delete", {
    account: accountOf(email),
    uuid,
    deleted,
  });

/** disconnect ends the connection in the settings, and returns their card. */
export async function disconnect(page: Page) {
  const settings = await openCard(page);
  await settings.getByRole("button", { name: "Disconnect" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disconnect" })
    .click();
  await expect(
    settings.getByText("Disconnected", { exact: true }),
  ).toBeVisible();
  return settings;
}

/** decline signs in to Cloudflare, but doesn't let Wazoo in. */
export async function decline(page: Page, email: string) {
  await page.getByLabel("Account").fill(accountOf(email));
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(
    page.getByText("Nothing was changed in Cloudflare."),
  ).toBeVisible();
}
