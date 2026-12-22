import { expect, test } from "@playwright/test";

test("Continue to sign in opens the WorkOS page", async ({ page }) => {
  await page.route("https://api.workos.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "WorkOS" }),
  );
  await page.goto("/sign-in/");
  await page.getByRole("checkbox").check();
  await page.locator("#country").selectOption("US");
  await page.getByRole("button", { name: "Continue to sign in" }).click();
  await page.waitForURL("https://api.workos.com/user_management/authorize?**");
  await expect(page.getByText("WorkOS")).toBeVisible();
});
