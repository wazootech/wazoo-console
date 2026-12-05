import { expect, test } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// Cancel on the "import existing token" form must discard the draft, so a
// typed secret does not reappear when the form opens again. Hermetic: the API
// is mocked and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000005";

test("Cancel clears the typed token, its label, and the reveal toggle", async ({
  page,
}) => {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        token: "e2e-platform-token",
        user: {
          uid: "usr_e2e_token_cancel",
          email: "token-cancel-e2e@example.com",
          displayName: "Token Cancel E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.route("https://api.wazoo.dev/**", (route) => route.abort());
  await page.addInitScript((worldId) => {
    localStorage.setItem(
      `wazoo_world_tokens_${worldId}`,
      JSON.stringify([{ name: "E2E token", token: "wzw_e2e_saved_token" }]),
    );
  }, WORLD_ID);

  await page.goto(`/worlds/${WORLD_ID}/sparql`);
  const openImportForm = async () => {
    await page.locator("#token-select").click();
    await page.getByRole("option", { name: /import existing token/i }).click();
  };

  await openImportForm();
  await page.locator("#manual-name").fill("Draft label");
  await page.locator("#manual-token").fill("wzw_typed_but_cancelled");
  await page.getByRole("button", { name: "Show token secret" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#manual-token")).toBeHidden();

  await openImportForm();
  await expect(page.locator("#manual-name")).toHaveValue("");
  await expect(page.locator("#manual-token")).toHaveValue("");
  await expect(page.locator("#manual-token")).toHaveAttribute(
    "type",
    "password",
  );
});
