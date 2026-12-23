import { expect, test, type Page } from "@playwright/test";

// scripts/ui-platform.mjs serves the countries: US, GB, MX and ZA.

/** Answers the sign-in request here and resolves to what the page sent. */
async function captureSignIn(page: Page) {
  const sent: unknown[] = [];
  await page.route("**/api/auth/sign-in/", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { url: "/sign-in/?done=1" } });
  });
  return sent;
}

test.describe("country for a new account", () => {
  test("is required, has no default, and is sent", async ({ page }) => {
    const sent = await captureSignIn(page);
    await page.goto("/sign-in/");
    const country = page.getByLabel("Country (for a new account)");
    await expect(country).toHaveValue("");
    await expect(country).toHaveAttribute("required", "");
    await expect(country.locator("option")).toHaveText([
      "Choose your country",
      "Mexico",
      "South Africa",
      "United Kingdom",
      "United States",
    ]);
    await expect(
      page.getByText("Wazoo is not available in every country yet."),
    ).toBeVisible();

    const next = page.getByRole("button", { name: "Continue to sign in" });
    await page.getByRole("checkbox").first().check();
    await expect(next).toBeDisabled();
    await country.selectOption("MX");
    await next.click();
    await page.waitForURL(/done=1/);
    expect(sent).toEqual([{ ageConfirmed: true, country: "MX" }]);
  });

  test("is not needed with an existing account", async ({ page }) => {
    const sent = await captureSignIn(page);
    await page.goto("/sign-in/");
    await page.getByRole("checkbox").first().check();
    await page
      .getByRole("button", { name: "I already have an account" })
      .click();
    await page.waitForURL(/done=1/);
    expect(sent).toEqual([{ ageConfirmed: true }]);
  });

  test("is asked again when it was skipped", async ({ page }) => {
    await page.goto("/sign-in/?error=unfinished");
    await expect(page.getByText(/^One more step:/)).toBeVisible();
    await expect(page.locator("#country")).toBeVisible();
  });

  test("can be left for another account", async ({ page }) => {
    await page.goto("/sign-in/?error=unfinished");
    const signOut = page.waitForResponse((r) => r.url().endsWith("/sign-out/"));
    await page.getByRole("link", { name: "Use another account" }).click();
    expect((await signOut).status()).toBe(307);
    await expect(page).toHaveURL(/\/sign-in\/$/);
    await expect(page.getByText(/^One more step:/)).toHaveCount(0);
  });
});

test("a new person hears that the alpha is full", async ({ page }) => {
  await page.goto("/sign-in/?error=full");
  await expect(page.getByText(/^The alpha is full for now/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Use another account" }),
  ).toBeVisible();
});

test.describe("in Spanish", () => {
  test.use({ locale: "es" });
  test("says that the alpha is full", async ({ page }) => {
    await page.goto("/sign-in/?error=full");
    await expect(page.getByText(/^La alfa está completa/)).toBeVisible();
  });

  test("names and sorts the countries", async ({ page }) => {
    await page.goto("/sign-in/?error=unfinished");
    await expect(page.locator("#country option")).toHaveText([
      "Elige tu país",
      "Estados Unidos",
      "México",
      "Reino Unido",
      "Sudáfrica",
    ]);
    await expect(
      page.getByText("Wazoo aún no está disponible en todos los países."),
    ).toBeVisible();
    await expect(page.getByText(/^Falta un paso:/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Usar otra cuenta" }),
    ).toBeVisible();
  });
});

test("a visitor without a session starts at our sign-in page", async ({
  page,
}) => {
  for (const path of ["/", "/worlds/", "/tokens/", "/settings/"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in\/$/);
    await expect(page.locator("#country")).toBeVisible();
  }
});
