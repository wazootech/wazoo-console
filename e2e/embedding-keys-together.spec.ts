import { expect, test, type Page } from "@playwright/test";
import { failure, signIn } from "./stubbed-session";
import {
  cardOf,
  credential,
  KEY,
  list,
  openai,
  serveKeys,
} from "./embedding-keys-api";

const TYPED = "e2e-made-up-half-typed";

/** Saves the OpenAI key while the person is typing in the other form. */
async function saveWhileTyping(page: Page, change: "saved" | "refused") {
  const api = await serveKeys(page, list());
  let answer = () => {};
  api.ready = new Promise<void>((resolve) => (answer = resolve));
  if (change === "refused") api.put = failure(502, "UNAVAILABLE");
  await page.goto("/settings");
  const row = cardOf(page).getByRole("region", { name: "OpenRouter" });
  await row.getByRole("button", { name: "Add key" }).click();
  await openai(page).getByRole("button", { name: "Add key" }).click();
  await page.getByLabel("OpenAI key", { exact: true }).fill(KEY);
  await openai(page).getByRole("button", { name: "Save key" }).click();
  const other = page.getByLabel("OpenRouter key");
  await other.pressSequentially(TYPED);
  return { api, answer, other };
}

test.beforeEach(({ page }) => signIn(page));

test("a saved key leaves the other form and its focus alone", async ({
  page,
}) => {
  const { api, answer, other } = await saveWhileTyping(page, "saved");
  api.list = list(credential());
  answer();
  await expect(openai(page)).toContainText("Key saved");
  await expect(other).toBeFocused();
  await expect(other).toHaveValue(TYPED);
});

test("a refused key leaves the focus in the other form", async ({ page }) => {
  const { answer, other } = await saveWhileTyping(page, "refused");
  answer();
  await expect(openai(page).getByRole("alert")).toBeVisible();
  await expect(other).toBeFocused();
});

test("the other form outlives a failed check", async ({ page }) => {
  const { api, answer, other } = await saveWhileTyping(page, "saved");
  api.list = failure(502, "WORLDS_UNAVAILABLE");
  answer();
  await expect(cardOf(page).getByRole("alert")).toContainText(
    "can't check your keys",
  );
  await expect(cardOf(page).getByRole("status")).toContainText("is saved");
  await expect(other).toBeFocused();
  await expect(other).toHaveValue(TYPED);
  await expect(cardOf(page).getByText("No key")).toHaveCount(0);

  api.list = list(credential());
  await cardOf(page).getByRole("button", { name: "Check again" }).click();
  await expect(openai(page)).toContainText("Key saved");
  await expect(other).toHaveValue(TYPED);
});
