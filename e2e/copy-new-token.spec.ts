import { expect, test, type Page } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// A new token is shown once. It can be copied while it stays hidden, and it
// must not leak on the way. Hermetic: the API is mocked, the tokens are made up.

const WORLD_ID = "w_00000000000000000000000006";
const TOKEN = "made_up_token_for_e2e";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

const text = {
  en: {
    create: "Create Token",
    submit: "Create",
    copy: "Copy token",
    copied: "Copied to clipboard",
    failed: "Could not copy",
  },
  es: {
    create: "Crear token",
    submit: "Crear",
    copy: "Copiar token",
    copied: "Copiado al portapapeles",
    failed: "No se pudo copiar",
  },
};
type Text = (typeof text)["en"];

/** Keeps what the page logs and asks for, to look for the token in it. */
function watch(page: Page) {
  const seen: string[] = [];
  page.on("console", (message) => seen.push(message.text()));
  page.on("pageerror", (error) => seen.push(String(error)));
  page.on("request", (request) => seen.push(request.url()));
  return seen;
}

async function mockApi(page: Page) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) throw new Error("baseURL is required for this spec");
  await page
    .context()
    .addCookies([...sessionCookies(baseURL, "e2e-platform-token")]);
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { user: { uid: "e2e", email: "a@b.test" } } }),
  );
  await page.route("https://api.wazoo.dev/**", (route) => route.abort());
  const made = { uid: "tok_e2e", name: "Laptop", token: TOKEN };
  const answers = [
    ["**/v1/auth/api-tokens**", made],
    [`**/v1/worlds/${WORLD_ID}/auth/tokens**`, { token: made }],
  ] as const;
  for (const [url, json] of answers) {
    await page.route(url, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ headers: cors, json })
        : route.fulfill({ headers: cors, json: { tokens: [] } }),
    );
  }
}

/** Creates a token on the page that is open. */
async function fill(page: Page, kind: "platform" | "world", t: Text) {
  if (kind === "world") {
    await page.locator("#world-token-name").fill("Laptop");
    await page.getByRole("button", { name: t.create }).click();
    return;
  }
  await page.getByRole("button", { name: t.create }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#tokenName").fill("Laptop");
  await dialog.getByRole("button", { name: t.submit, exact: true }).click();
}

async function createPlatformToken(page: Page, t: Text) {
  await page.goto("/tokens/");
  await fill(page, "platform", t);
}

async function createWorldToken(page: Page, t: Text) {
  await page.goto(`/worlds/${WORLD_ID}/tokens/`);
  await fill(page, "world", t);
}

const kinds = [
  ["platform", createPlatformToken],
  ["world", createWorldToken],
] as const;

for (const locale of ["en", "es"] as const) {
  const t = text[locale];
  test.describe(`a new token (${locale})`, () => {
    test.use({ locale });

    for (const [kind, create] of kinds) {
      test(`${kind}: is copied with the keyboard and stays hidden`, async ({
        page,
        context,
      }) => {
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        const seen = watch(page);
        await mockApi(page);
        await create(page, t);

        const copy = page.getByRole("button", { name: t.copy, exact: true });
        await copy.focus();
        await page.keyboard.press("Enter");

        await expect(
          page.locator("[aria-live=polite]").getByText(t.copied),
        ).toBeAttached();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          TOKEN,
        );
        await expect(copy).toBeFocused();
        // Neither shown nor in an attribute, such as an accessible name.
        expect(await page.locator("main").innerHTML()).not.toContain(TOKEN);
        expect(page.url()).not.toContain(TOKEN);
        expect(seen.filter((line) => line.includes(TOKEN))).toEqual([]);
      });

      test(`${kind}: a refused copy says so`, async ({ page }) => {
        const seen = watch(page);
        await page.addInitScript(() => {
          navigator.clipboard.writeText = (value) =>
            Promise.reject(new Error(`refused: ${value}`));
        });
        await mockApi(page);
        await create(page, t);
        await page.getByRole("button", { name: t.copy, exact: true }).click();

        await expect(
          page.getByRole("alert").filter({ hasText: t.failed }),
        ).toBeVisible();
        await expect(page.getByText(t.copied)).toHaveCount(0);
        expect(await page.locator("main").innerHTML()).not.toContain(TOKEN);
        expect(seen.filter((line) => line.includes(TOKEN))).toEqual([]);
      });
    }
  });
}

for (const [kind, create] of kinds) {
  for (const dismiss of [true, false]) {
    test(`${kind}: the next token starts hidden (${dismiss ? "after" : "without"} Dismiss)`, async ({
      page,
    }) => {
      await mockApi(page);
      await create(page, text.en);
      await page.getByRole("button", { name: "Show token" }).click();
      await expect(page.getByText(TOKEN)).toBeVisible();
      if (dismiss) await page.getByRole("button", { name: "Dismiss" }).click();

      // Again on the same page: a new visit would start hidden anyway.
      const answer = page.waitForResponse(
        (r) => r.request().method() === "POST" && r.url().includes("tokens"),
      );
      await fill(page, kind, text.en);
      await answer;
      await expect(
        page.getByRole("button", { name: "Show token" }),
      ).toBeVisible();
      await expect(page.getByText(TOKEN)).toHaveCount(0);
    });
  }
}

test("the message belongs to the last click", async ({ page }) => {
  // Each copy waits until the test settles it, in any order.
  await page.addInitScript(() => {
    const copies: Array<(copied: boolean) => void> = [];
    Object.assign(window, { copies });
    navigator.clipboard.writeText = () =>
      new Promise((resolve, reject) =>
        copies.push((copied) => (copied ? resolve() : reject(new Error("no")))),
      );
  });
  const settle = (index: number, copied: boolean) =>
    page.evaluate(
      ([i, ok]) => {
        const { copies } = window as unknown as {
          copies: Array<(copied: boolean) => void>;
        };
        copies[Number(i)](Boolean(ok));
        // Long enough for the page to show a message.
        return new Promise((done) => setTimeout(done, 100));
      },
      [index, copied],
    );
  await mockApi(page);
  await createPlatformToken(page, text.en);
  const copy = page.getByRole("button", { name: "Copy token" });
  const copied = page.getByText("Copied to clipboard");
  const failed = page.getByText("Could not copy");

  // The older one succeeds while the newer one is pending.
  await copy.click();
  await copy.click();
  await settle(0, true);
  await expect(copied).toHaveCount(0);
  await settle(1, false);
  await expect(failed).toBeVisible();

  // The older one fails after the newer one is done.
  await copy.click();
  await copy.click();
  await settle(3, true);
  await expect(copied).toHaveCount(1);
  await settle(2, false);
  await expect(copied).toHaveCount(1);
  await expect(failed).toHaveCount(0);
});

test("a browser without a clipboard says that it could not copy", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await mockApi(page);
  await createPlatformToken(page, text.en);
  await page.getByRole("button", { name: "Copy token" }).click();
  await expect(page.getByText("Could not copy")).toBeVisible();
});
