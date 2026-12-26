import type { Page } from "@playwright/test";
import { data, importInto, platform, sessionToken } from "./support/api";
import { expect } from "./support/test";
import { test } from "./support/worlds";

/** keys is the part of the settings about the person's embedding keys. */
const keys = (page: Page) => page.locator("#embedding-keys");

/** row is the part about the OpenAI key. */
const row = (page: Page) =>
  keys(page).getByRole("region", { name: "OpenAI", exact: true });

/** save types a made-up key into the form that `button` opens. */
async function save(page: Page, button: string, key: string) {
  await row(page).getByRole("button", { name: button }).click();
  await page.getByLabel("OpenAI key", { exact: true }).fill(key);
  await row(page).getByRole("button", { name: "Save key" }).click();
  await expect(keys(page).getByRole("status")).toContainText(
    "Your OpenAI key is saved.",
  );
  await expect(row(page)).toContainText(`ends in ${key.slice(-4)}.`);
  expect(await page.content()).not.toContain(key);
}

test("a person's own key turns search by meaning on, until it is removed", async ({
  page,
  context,
  world,
}) => {
  await importInto(world.token, world.id, "text/plain", "The physician is in.");
  const search = () =>
    data(world.token, "POST", `${world.id}/search`, { query: "doctor" });
  expect((await search()).text).not.toContain("physician");

  await page.goto("/settings/");
  await expect(row(page)).toContainText("You have not saved a key");
  await save(page, "Add key", "journeys-made-up-first-key-1111");

  // No console page yet: a person chooses the model through the API.
  const model = { embeddingModel: "openai/text-embedding-3-small" };
  const chosen = await data(world.token, "PATCH", world.id, model);
  expect(chosen.status, chosen.text).toBe(200);
  const indexed = await data(world.token, "POST", `${world.id}/reindex`);
  expect(indexed.json()).toMatchObject({ status: "completed" });
  const found = await search();
  expect(found.json()).toMatchObject({ mode: "semantic" });
  expect(found.text).toContain("The physician is in.");

  await save(page, "Replace key", "journeys-made-up-second-key-2222");
  expect((await search()).text).toContain("The physician is in.");

  await row(page).getByRole("button", { name: "Remove key" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove key" })
    .click();
  await expect(row(page)).toContainText("You removed the key on");
  expect((await search()).text).not.toContain("physician");

  const session = await sessionToken(context);
  const left = await platform(session, "GET", "/users/me/embedding-providers");
  expect(left.json()).toMatchObject({
    providers: [{ provider: "openai", status: "revoked", last4: "2222" }],
  });
});
