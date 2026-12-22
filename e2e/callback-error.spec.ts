import { expect, test } from "@playwright/test";

// A failed sign-in must not hand the error's internals to the browser. Both
// requests fail before the handler contacts WorkOS, so no credentials or open
// network are needed.

const failures = {
  "without sign-in parameters": "/callback/",
  "without the sign-in cookie": "/callback/?code=not-a-code&state=not-a-state",
};

test.describe("sign-in callback errors", () => {
  for (const [name, path] of Object.entries(failures)) {
    test(`returns to the sign-in page ${name}`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(303);
      expect(res.headers().location).toBe("/sign-in/?error=failed");
      expect(await res.text()).toBe("");
    });
  }
});

const messages = {
  en: "Sign-in did not work. Please try again.",
  es: "No se pudo iniciar sesión. Inténtalo de nuevo.",
};

for (const [locale, message] of Object.entries(messages)) {
  test.describe(`failed sign-in page in ${locale}`, () => {
    test.use({ locale });
    test("says so and lets the person try again", async ({ page }) => {
      await page.goto("/callback/");
      await expect(page).toHaveURL(/\/sign-in\/\?error=failed$/);
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      await page.getByRole("checkbox").first().check();
      await expect(page.locator("main button").last()).toBeEnabled();
    });
  });
}

test("the plain sign-in page shows no error", async ({ page }) => {
  for (const path of ["/sign-in/", "/sign-in/?error=anything"]) {
    await page.goto(path);
    await expect(page.getByRole("checkbox").first()).toBeVisible();
    await expect(page.getByText(messages.en)).toHaveCount(0);
  }
});
