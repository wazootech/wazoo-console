import { expect, test } from "@playwright/test";
import { answerWith, serve, signIn } from "./cloudflare-api";

const world = (id: string, storageLocation?: string) => ({
  id,
  displayName: `World ${id}`,
  state: "ACTIVE",
  region: "wnam",
  backend: "d1",
  storageLocation,
});

test.beforeEach(({ page }) => signIn(page));

for (const [state, text, form] of [
  ["CONNECTED", "stored in your Cloudflare account", true],
  ["DISCONNECTED", "stored by Wazoo", true],
  ["UNREACHABLE", "You can't create a world now", false],
  ["DATABASE_CHANGED", "You can't create a world now", false],
  ["DATABASE_LOST", "You can't create a world now", false],
] as const) {
  test(`creating a world while ${state}`, async ({ page }) => {
    await serve(page, "GET", "", answerWith({ state }));
    await page.route(/\/v1\/worlds\/?$/, (route) =>
      route.fulfill({ json: { worlds: [world("one", "CLOUDFLARE")] } }),
    );
    await page.goto("/worlds");
    await expect(page.getByRole("link", { name: /World one/ })).toContainText(
      "Your Cloudflare account",
    );
    await page.getByRole("button", { name: "Create World" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(text);
    await expect(dialog.getByRole("textbox")).toHaveCount(form ? 1 : 0);
    await expect(
      dialog.getByRole("link", { name: "Cloudflare settings" }),
    ).toHaveCount(form ? 0 : 1);
  });
}

for (const [state, shown] of [
  ["CONNECTED", "stored in your Cloudflare account"],
  ["SETTING_UP", null],
] as const) {
  test(`a late answer of ${state} keeps the typed name`, async ({ page }) => {
    let send = () => {};
    const late = new Promise<void>((resolve) => (send = resolve));
    await page.route(/\/v1\/users\/me\/cloudflare\/?$/, async (route) => {
      await late;
      await route.fulfill(answerWith({ state }));
    });
    await page.route(/\/v1\/worlds\/?$/, (route) =>
      route.fulfill({ json: { worlds: [world("one")] } }),
    );
    await page.goto("/worlds");
    await page.getByRole("button", { name: "Create World" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("My notes");
    const answered = page.waitForResponse(/\/me\/cloudflare\/?$/);
    send();
    await (await answered).finished();
    // During an update, where the world goes is not known yet.
    if (shown) await expect(dialog).toContainText(shown);
    else await page.waitForTimeout(500);
    await expect(dialog.getByRole("textbox")).toHaveValue("My notes");
    await expect(dialog.getByText("stored by Wazoo")).toHaveCount(0);
  });
}

test("a world says where it is stored, if the API does", async ({ page }) => {
  let storage: string | undefined = "CLOUDFLARE";
  await page.route(/\/v1\/worlds\/one\/?$/, (route) =>
    route.fulfill({ json: { world: world("one", storage) } }),
  );
  await page.goto("/worlds/one");
  const place = page.getByRole("heading", { name: "Stored in" });
  await expect(place).toBeVisible();
  storage = undefined;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Backend" })).toBeVisible();
  await expect(place).toHaveCount(0);
});
