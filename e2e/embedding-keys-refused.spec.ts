import { expect, test } from "@playwright/test";
import { answerWith, cardOf, failure, serve, signIn } from "./cloudflare-api";
import {
  cardOf as keysOf,
  credential,
  KEY,
  list,
  LIST,
  openai,
  serveKeys,
} from "./embedding-keys-api";
import { sessionCookies } from "./session-cookies";

test("a change needs our own origin and a session", async ({
  context,
  request,
  baseURL,
}) => {
  const path = `${LIST}/openai/`;
  const data = { apiKey: KEY };
  const own = { origin: baseURL! };
  expect((await request.put(path, { headers: own, data })).status()).toBe(401);
  expect((await request.delete(path, { headers: own })).status()).toBe(401);

  await context.addCookies([...sessionCookies(baseURL!, "e2e-platform-token")]);
  for (const headers of [{ origin: "https://sibling.wazoo.dev" }, {}]) {
    const put = await context.request.put(path, { headers, data });
    expect(put.status()).toBe(403);
    const removal = await context.request.delete(path, { headers });
    expect(removal.status()).toBe(403);
  }
});

test.describe("signed in", () => {
  test.beforeEach(({ page }) => signIn(page));

  test("a 403 does not advise to try again", async ({ page }) => {
    const refused = failure(403, "FORBIDDEN");
    const advice = "Sign out, then sign in again.";
    const api = await serveKeys(page, list(credential()));
    api.put = refused;
    api.remove = refused;
    await page.goto("/settings");
    await openai(page).getByRole("button", { name: "Replace key" }).click();
    await page.getByLabel("OpenAI key", { exact: true }).fill(KEY);
    await openai(page).getByRole("button", { name: "Save key" }).click();
    await expect(openai(page).getByRole("alert")).toContainText(advice);
    await openai(page).getByRole("button", { name: "Cancel" }).click();

    await openai(page).getByRole("button", { name: "Remove key" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Remove key" }).click();
    await expect(dialog.getByRole("alert")).toContainText(advice);

    api.list = refused;
    await page.reload();
    await expect(keysOf(page).getByRole("alert")).toContainText(advice);
  });

  test("removing a key that is not there refreshes the list", async ({
    page,
  }) => {
    const api = await serveKeys(page, list(credential()));
    api.remove = failure(404, "NOT_FOUND");
    await page.goto("/settings");
    await openai(page).getByRole("button", { name: "Remove key" }).click();
    api.list = list();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Remove key" }).click();
    await expect(openai(page)).toContainText("No key");
    await expect(dialog).toHaveCount(0);
    await expect(keysOf(page).getByRole("status")).toHaveText("");
  });

  test("Escape does not hide a removal that then fails", async ({ page }) => {
    const api = await serveKeys(page, list(credential()));
    let answer = () => {};
    api.ready = new Promise<void>((resolve) => (answer = resolve));
    api.remove = failure(502, "WORLDS_UNAVAILABLE");
    await page.goto("/settings");
    const remove = openai(page).getByRole("button", { name: "Remove key" });
    await remove.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Remove key" }).click();
    await expect.poll(() => api.sent).toContain("DELETE /openai");
    // The browser asks before the first one only.
    for (let n = 0; n < 3; n++) await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    answer();
    await expect(dialog.getByRole("alert")).toContainText("could not confirm");

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await remove.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
  });

  test("Escape does not hide a Cloudflare step that then fails", async ({
    page,
  }) => {
    await serve(page, "GET", "", answerWith());
    let answer = () => {};
    const ready = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/v1/users/me/cloudflare**", async (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      await ready;
      return route.fulfill(failure(502, "WORLDS_UNAVAILABLE"));
    });
    await page.goto("/settings");
    await cardOf(page).getByRole("button", { name: "Disconnect" }).click();
    const dialog = page.getByRole("dialog");
    const sent = page.waitForRequest((one) => one.method() === "DELETE");
    await dialog.getByRole("button", { name: "Disconnect" }).click();
    await sent;
    for (let n = 0; n < 3; n++) await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    answer();
    await expect(dialog.getByRole("alert")).toBeVisible();
  });
});
