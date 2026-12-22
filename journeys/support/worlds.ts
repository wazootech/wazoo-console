import type { Page } from "@playwright/test";
import { expect, test as base } from "./test";

/** createWorld creates a world in the console and returns its ID. */
export async function createWorld(page: Page, name: string): Promise<string> {
  await page.goto("/worlds/");
  await page.getByRole("button", { name: "Create World" }).click();
  await page.getByLabel("Display name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("World created successfully.")).toBeVisible();
  const id = await page.getByRole("dialog").locator("code").innerText();
  await page.getByRole("button", { name: "Done" }).click();
  return id;
}

/** createToken creates a world token in the console and returns its secret. */
export async function createToken(page: Page, world: string, name: string) {
  await page.goto(`/worlds/${world}/tokens/`);
  await page.getByLabel(/^Token name/).fill(name);
  await page.getByRole("button", { name: "Create Token" }).click();
  await expect(page.getByText("New Token Created")).toBeVisible();
  await page.getByRole("button", { name: "Show token" }).click();
  const secret = await page
    .locator("code")
    .filter({ hasText: /^wzw_/ })
    .innerText();
  await page.getByRole("button", { name: "Dismiss" }).click();
  return secret;
}

export interface OpenWorld {
  id: string;
  token: string;
}

/** test signs a person in and gives them a world, with its token in the tab. */
export const test = base.extend<{ world: OpenWorld }>({
  world: async ({ page, email }, provide) => {
    expect(email).toBeTruthy(); // Signed in by the fixture.
    const id = await createWorld(page, "Journey world");
    await provide({ id, token: await createToken(page, id, "Console") });
  },
});
