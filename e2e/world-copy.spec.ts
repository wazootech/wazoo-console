import { expect, test, type Page } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// What the console says about a deleted world, an empty text export and a search
// without matches must be true. Hermetic: the API is mocked and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000005";

async function openWorld(page: Page, path: string) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { user: { uid: "e2e", email: "a@b.test" } } }),
  );
  await page.route(`**/v1/worlds/${WORLD_ID}`, (route) =>
    route.fulfill({
      json: {
        world: { id: WORLD_ID, displayName: "Field notes", state: "ACTIVE" },
      },
    }),
  );
  await page.addInitScript((id) => {
    sessionStorage.setItem(
      `wazoo_world_tokens_${id}`,
      JSON.stringify([{ name: "E2E token", token: "wzw_e2e_copy_token" }]),
    );
  }, WORLD_ID);
  await page.goto(`/worlds/${WORLD_ID}/${path}`);
}

test("an empty text export doesn't call the world empty", async ({ page }) => {
  await page.route("**/worlds/*/export?format=*", (route) =>
    route.fulfill({ body: "" }),
  );
  await openWorld(page, "export/");
  await page.getByRole("button", { name: /^Plain Text/ }).click();
  await expect(page.getByText("No text to export")).toBeVisible();
  await expect(page.getByText("World is Empty")).toHaveCount(0);

  await page.getByRole("button", { name: /^Turtle/ }).click();
  await expect(page.getByText("World is Empty")).toBeVisible();
});

test("the delete dialog says that a world can be restored", async ({
  page,
}) => {
  await openWorld(page, "");
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("You have 30 days to restore this World");
  await expect(dialog).not.toContainText("cannot be undone");
});

for (const [locale, before, after] of [
  [
    "en",
    "Enter a search query to search the world graph.",
    "Nothing matched your search.",
  ],
  [
    "es",
    "Introduce una consulta para buscar en el grafo del mundo.",
    "Ningún resultado coincide con tu búsqueda.",
  ],
]) {
  test.describe(`a search without matches (${locale})`, () => {
    test.use({ locale });
    test("says that nothing matched", async ({ page }) => {
      await page.route("**/worlds/*/search", (route) =>
        route.fulfill({ json: { results: [], mode: "keyword" } }),
      );
      await openWorld(page, "search/");
      await expect(page.getByText(before)).toBeVisible();
      await page.locator("form input").first().fill("zebra");
      await page.locator("form button[type=submit]").click();
      await expect(page.getByText(after)).toBeVisible();
      await expect(page.getByText(before)).toHaveCount(0);
    });
  });
}
