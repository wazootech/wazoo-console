import { expect, test, type Page } from "@playwright/test";
import {
  answerWith,
  cardOf as cloudflareCardOf,
  expectAccessible,
  failure,
  serve,
  signIn,
  type Answer,
} from "./cloudflare-api";

// Only made-up keys. The API is a stand-in, so no key leaves the browser.
const KEY = "e2e-made-up-provider-key-Zq4w";
const LIST = "/v1/users/me/embedding-providers";
const CARD = "#embedding-keys";

const credential = (changes = {}) => ({
  provider: "openai",
  status: "active",
  fingerprint: "3f9a1c2e",
  last4: "Zq4w",
  createTime: "2026-12-20T12:00:00.000Z",
  ...changes,
});
const list = (...providers: object[]): Answer => ({ json: { providers } });

/** serveKeys answers the three calls. Change an answer to change the next. */
async function serveKeys(page: Page, first: Answer) {
  const api = {
    list: first,
    put: { json: credential() } as Answer,
    remove: { status: 204, json: {} } as Answer,
    sent: [] as string[],
    bodies: [] as unknown[],
  };
  await page.route(
    (url) => url.pathname.startsWith(LIST),
    (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/\/$/, "");
      api.sent.push(`${request.method()} ${path.slice(LIST.length)}`.trim());
      if (request.method() === "GET") return route.fulfill(api.list);
      if (request.method() === "DELETE") {
        return api.remove.status === 204
          ? route.fulfill({ status: 204 })
          : route.fulfill(api.remove);
      }
      api.bodies.push(request.postDataJSON());
      return route.fulfill(api.put);
    },
  );
  return api;
}

const cardOf = (page: Page) => page.locator(CARD);
const openai = (page: Page) =>
  cardOf(page).getByRole("region", { name: "OpenAI", exact: true });

test.beforeEach(({ page }) => signIn(page));

test("a key can be added, and is nowhere in the page afterwards", async ({
  page,
}) => {
  const urls: string[] = [];
  const logs: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  page.on("console", (message) => logs.push(message.text()));
  const api = await serveKeys(page, list());
  await page.goto("/settings");
  await expect(openai(page)).toContainText("No key");
  await openai(page).getByRole("button", { name: "Add key" }).click();

  const field = page.getByLabel("OpenAI key", { exact: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("type", "password");
  await expect(field).toHaveAttribute("autocomplete", "off");
  await expect(field).not.toHaveAttribute("name");
  await expectAccessible(page, CARD);
  await field.fill(` ${KEY} `);
  api.list = list(credential());
  await openai(page).getByRole("button", { name: "Save key" }).click();

  await expect(cardOf(page).getByRole("status")).toContainText(
    "Your OpenAI key is saved. Wazoo has not tested it.",
  );
  await expect(openai(page)).toContainText(
    "Saved on December 20, 2026. The key ends in Zq4w.",
  );
  await expect(field).toHaveCount(0);
  expect(api.sent).toContain("PUT /openai");
  expect(api.bodies).toEqual([{ apiKey: KEY }]);
  expect(await page.content()).not.toContain(KEY);
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect([stored, page.url(), ...urls, ...logs].join("\n")).not.toContain(KEY);
  // The badge fades to its new color, which would fail the contrast check.
  await expect(openai(page).getByText("Key saved")).toHaveCSS(
    "background-color",
    "rgb(255, 140, 0)",
  );
  await expectAccessible(page, CARD);
});

test("a key can be replaced, and the new field is empty", async ({ page }) => {
  const api = await serveKeys(page, list(credential()));
  await page.goto("/settings");
  await openai(page).getByRole("button", { name: "Replace key" }).click();
  const field = page.getByLabel("OpenAI key", { exact: true });
  await expect(field).toHaveValue("");
  await field.fill(KEY);
  await openai(page).getByRole("button", { name: "Cancel" }).click();
  await openai(page).getByRole("button", { name: "Replace key" }).click();
  await expect(field).toHaveValue("");

  await field.fill("e2e-made-up-second-key-9999");
  api.list = list(
    credential({ last4: "9999", rotateTime: "2026-12-24T12:00:00.000Z" }),
  );
  await field.press("Enter");
  await expect(openai(page)).toContainText(
    "Saved on December 24, 2026. The key ends in 9999.",
  );
  expect(api.bodies).toEqual([{ apiKey: "e2e-made-up-second-key-9999" }]);
});

test("removing a key says first what stops working", async ({ page }) => {
  const api = await serveKeys(page, list(credential()));
  await page.goto("/settings");
  const remove = openai(page).getByRole("button", { name: "Remove key" });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Remove your OpenAI key?" });
  await expect(dialog).toContainText(
    "Search by meaning stops in every world that uses a model from OpenAI.",
  );
  await expect(dialog).toContainText("For up to a minute");
  await expect(dialog).toContainText("also revoke the key at OpenAI");
  await expectAccessible(page, "dialog[open]");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(api.sent).not.toContain("DELETE /openai");

  await remove.click();
  api.remove = failure(502, "WORLDS_UNAVAILABLE");
  await dialog.getByRole("button", { name: "Remove key" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "could not confirm that the key was removed",
  );
  api.remove = { status: 204, json: {} };
  api.list = list(
    credential({
      status: "revoked",
      revokeTime: "2026-12-26T12:00:00.000Z",
    }),
  );
  await dialog.getByRole("button", { name: "Remove key" }).click();
  await expect(cardOf(page).getByRole("status")).toContainText(
    "Your OpenAI key is removed. For up to a minute",
  );
  await expect(openai(page)).toContainText(
    "You removed the key on December 26, 2026.",
  );
  await expect(openai(page).getByRole("button")).toHaveText(["Add key"]);
});

for (const [name, answer, text] of [
  ["not enabled", failure(503, "EMBEDDINGS_NOT_CONFIGURED"), "save embedding"],
  ["a lost answer", failure(502, "UNAVAILABLE"), "could not confirm"],
  ["a refused form", failure(400, "INVALID_ARGUMENT"), "not a complete key"],
] as const) {
  test(`a key that was not saved says why: ${name}`, async ({ page }) => {
    const api = await serveKeys(page, list());
    api.put = answer;
    await page.goto("/settings");
    await openai(page).getByRole("button", { name: "Add key" }).click();
    const field = page.getByLabel("OpenAI key", { exact: true });
    await field.fill(KEY);
    await field.press("Enter");
    await expect(openai(page).getByRole("alert")).toContainText(text);
    await expect(openai(page)).not.toContainText("From the API");
    await expect(field).toBeFocused();
    await expectAccessible(page, CARD);
  });
}

test("a key of the wrong form is not sent", async ({ page }) => {
  const api = await serveKeys(page, list());
  await page.goto("/settings");
  await openai(page).getByRole("button", { name: "Add key" }).click();
  const field = page.getByLabel("OpenAI key", { exact: true });
  await field.fill("too short");
  await field.press("Enter");
  await expect(openai(page).getByRole("alert")).toContainText("16 to 512");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  expect(api.bodies).toEqual([]);
});

test("a refused key of one provider leaves the other as it is", async ({
  page,
}) => {
  const other = { provider: "openrouter", last4: "7777", status: "invalid" };
  await serveKeys(page, list(credential(), credential(other)));
  await page.goto("/settings");
  const row = cardOf(page).getByRole("region", { name: "OpenRouter" });
  await expect(row).toContainText("Key refused");
  await expect(row).toContainText(
    "OpenRouter refused the key that ends in 7777 several times in a row",
  );
  await expect(openai(page)).toContainText("Key saved");
  await expectAccessible(page, CARD);
});

test("a 401 for the keys alone does not sign the person out", async ({
  page,
}) => {
  await serveKeys(page, failure(401, "UNAUTHORIZED"));
  await page.goto("/settings");
  await expect(cardOf(page).getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/$/);
});

test("a failed check does not look like a missing key", async ({ page }) => {
  const api = await serveKeys(page, failure(502, "WORLDS_UNAVAILABLE"));
  await page.goto("/settings");
  await expect(cardOf(page).getByRole("alert")).toContainText(
    "can't check your keys",
  );
  await expect(cardOf(page).getByText("No key")).toHaveCount(0);
  api.list = list(credential());
  await cardOf(page).getByRole("button", { name: "Check again" }).click();
  await expect(openai(page)).toContainText("Key saved");
});

test("the Cloudflare card leads to the keys", async ({ page }) => {
  await serveKeys(page, list());
  await serve(page, "GET", "", answerWith());
  await page.goto("/settings");
  await cloudflareCardOf(page)
    .getByRole("link", { name: "Go to your embedding keys" })
    .click();
  await expect(page).toHaveURL(/\/settings\/#embedding-keys$/);
  await expect(cardOf(page)).toBeInViewport();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("the card, the form and the dialog are translated", async ({ page }) => {
    await serveKeys(page, list(credential()));
    await page.goto("/settings");
    await expect(cardOf(page)).toContainText("Claves de embeddings");
    await expect(openai(page)).toContainText(
      "Guardada el 20 de diciembre de 2026. La clave termina en Zq4w.",
    );
    await openai(page).getByRole("button", { name: "Eliminar clave" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Durante un minuto como máximo");
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await openai(page).getByRole("button", { name: "Sustituir clave" }).click();
    await expect(page.getByLabel("Clave de OpenAI")).toBeFocused();
    await openai(page).getByRole("button", { name: "Guardar clave" }).waitFor();
  });
});
