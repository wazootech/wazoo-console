import { expect, test } from "@playwright/test";
import { sessionCookies } from "./session-cookies";

test("sign-in blocks framing and removes legacy credentials", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("wazoo_world_tokens_test", "old");
    localStorage.setItem("wazoo_consent", "keep");
  });
  const response = await page.goto("/sign-in/");
  const headers = response?.headers();
  expect(headers?.["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers?.["x-frame-options"]).toBe("DENY");
  expect(headers?.["referrer-policy"]).toBe("no-referrer");
  expect(headers?.["x-content-type-options"]).toBe("nosniff");
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("wazoo_world_tokens_test")),
    )
    .toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("wazoo_consent"))).toBe(
    "keep",
  );
});

test("a made-up cookie cannot open a protected page", async ({
  context,
  baseURL,
}) => {
  await context.addCookies([...sessionCookies(baseURL!, "invalid")]);
  const res = await context.request.get("/worlds/", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(new URL(res.headers().location, baseURL).pathname).toMatch(
    /^\/sign-in\/?$/,
  );
});

test("rejects sibling origins and missing origins before mutations", async ({
  request,
}) => {
  for (const path of [
    "/api/auth/deletion/",
    "/api/worlds/test/billing/cancel/",
    "/v1/worlds/",
  ]) {
    for (const headers of [{ origin: "https://sibling.wazoo.dev" }, {}]) {
      expect((await request.post(path, { headers })).status()).toBe(403);
    }
  }
});

test("session and management requests keep the bearer server-side", async ({
  context,
  baseURL,
}) => {
  await context.addCookies([...sessionCookies(baseURL!, "e2e-platform-token")]);
  const session = await context.request.get("/api/auth/session/");
  expect(await session.json()).toEqual({ user: { uid: "e2e" } });
  const blocked = await context.request.post("/v1/auth/workos/", {
    headers: { origin: baseURL! },
  });
  expect(blocked.status()).toBe(404);
  const response = await context.request.post("/v1/worlds", {
    headers: { origin: baseURL! },
    data: { name: "test" },
  });
  expect(response.status()).toBe(201);
  expect(await response.json()).toEqual({ name: "test" });
});

for (const token of ["unavailable", "offline"]) {
  test(`preserves the session during a platform outage (${token}) until explicit logout`, async ({
    context,
    baseURL,
  }) => {
    await context.addCookies([...sessionCookies(baseURL!, token)]);
    for (const path of ["/worlds/", "/api/auth/session/"]) {
      const res = await context.request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(503);
      expect(res.headers()["set-cookie"]).toBeUndefined();
    }
    expect(
      (await context.request.get("/sign-in/", { maxRedirects: 0 })).status(),
    ).toBe(200);
    const logout = await context.request.post("/api/auth/logout/", {
      headers: { origin: baseURL! },
    });
    expect(logout.ok()).toBeTruthy();
    expect((await context.cookies()).some((c) => c.value === token)).toBe(
      false,
    );
  });
}
test("preserves encoded slash and percent in token names", async ({
  context,
  baseURL,
}) => {
  await context.addCookies([...sessionCookies(baseURL!, "e2e-platform-token")]);
  const path = "/v1/auth/api-tokens/team%2F50%25";
  const res = await context.request.delete(path + "/", {
    headers: { origin: baseURL! },
  });
  expect(await res.json()).toEqual({ path });
});
test("legacy logout requires the same origin and works after expiry", async ({
  context,
  baseURL,
  page,
}) => {
  await context.addCookies([...sessionCookies(baseURL!, "invalid")]);
  expect(
    (
      await context.request.post("/api/auth/logout/", {
        headers: { origin: "https://sibling.test" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (await context.request.get("/sign-out/", { maxRedirects: 0 })).status(),
  ).toBe(403);
  await page.goto("/sign-in/");
  await context.addCookies([...sessionCookies(baseURL!, "invalid")]);
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/sign-out/")),
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- runs in the browser page, outside React
    page.evaluate(() => window.location.assign("/sign-out")),
  ]);
  await page.waitForURL(/\/sign-in\/?$/);
  expect((await context.cookies()).some((c) => c.value === "invalid")).toBe(
    false,
  );
});

test("a failed session check offers a retry and keeps world tokens", async ({
  context,
  baseURL,
  page,
}) => {
  await context.addCookies([...sessionCookies(baseURL!, "e2e-platform-token")]);
  // Unmocked, this answers 401, which signs the page out and clears the tokens.
  await page.route("**/v1/worlds**", (route) =>
    route.fulfill({ json: { worlds: [] } }),
  );
  let down = true;
  await page.route("**/api/auth/session", (route) =>
    down
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { user: { uid: "e2e", email: "a@b.test" } } }),
  );
  await page.goto("/worlds/");
  await page.evaluate(() =>
    sessionStorage.setItem("wazoo_world_tokens_test", "kept"),
  );
  const retry = page.getByRole("button", { name: "Retry" });
  await expect(page.getByText("You are still signed in.")).toBeVisible();
  down = false;
  await retry.click();
  await expect(
    page.getByRole("heading", { name: "Worlds", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem("wazoo_world_tokens_test"),
    ),
  ).toBe("kept");
});
