import { expect, test } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

// Someone who revokes a token must be able to trust that it is gone. When the
// API refuses, the page has to say so and keep showing the token. Hermetic: the
// API is mocked and no credentials are needed.

const WORLD_ID = "w_00000000000000000000000004";
const TOKEN_UID = "tok_e2e_revoke";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

test("a world token that could not be revoked stays, with the reason", async ({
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
          uid: "usr_e2e_revoke",
          email: "revoke-e2e@example.com",
          displayName: "Revoke E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  let refuse = true;
  let revoked = false;
  await page.route("https://api.wazoo.dev/**", (route) => route.abort());
  await page.route(`**/v1/worlds/${WORLD_ID}/auth/tokens**`, (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: cors });
    }
    if (request.method() === "DELETE") {
      if (refuse) {
        return route.fulfill({
          status: 503,
          headers: cors,
          json: { error: { code: "UNAVAILABLE", message: "Try again later" } },
        });
      }
      revoked = true;
      return route.fulfill({ status: 200, headers: cors, json: {} });
    }
    const token = {
      uid: TOKEN_UID,
      name: "Laptop",
      scopes: ["data:read"],
      createTime: "2026-01-01T00:00:00Z",
    };
    return route.fulfill({
      headers: cors,
      json: { tokens: revoked ? [] : [token] },
    });
  });

  await page.goto(`/worlds/${WORLD_ID}/tokens`);
  await expect(page.getByText("Laptop")).toBeVisible();
  await expect(page.getByText("data:read")).toBeVisible();
  const revoke = page.getByRole("button", { name: /revoke/i });

  await revoke.click();
  await expect(page.getByText("Try again later")).toBeVisible();
  await expect(page.getByText("Laptop")).toBeVisible();

  refuse = false;
  await revoke.click();
  await expect(page.getByText("No world tokens yet.")).toBeVisible();
  await expect(page.getByText("Try again later")).toBeHidden();
});
