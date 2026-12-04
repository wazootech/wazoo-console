import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { sessionCookies } from "./session-cookies";

// A downloaded export is someone's backup, so it must hold the whole world. The
// API stops a JSON export at 1,000 facts unless it is asked for more, and the
// console used to save that first page as if it were everything. Hermetic: the
// data plane is mocked with the same paging rule.

const WORLD_ID = "w_00000000000000000000000003";
const FACTS = 1500;

test("a JSON download has every fact of a world with more than 1,000", async ({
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
          uid: "usr_e2e_export",
          email: "export-e2e@example.com",
          displayName: "Export E2E",
          state: "ACTIVE",
          createTime: "2026-01-01T00:00:00Z",
        },
      },
    }),
  );
  await page.addInitScript((worldId) => {
    localStorage.setItem(
      `wazoo_world_tokens_${worldId}`,
      JSON.stringify([{ name: "E2E token", token: "wzw_e2e_export_token" }]),
    );
  }, WORLD_ID);
  await page.route("**/worlds/*/export?format=*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const count = Math.min(FACTS, Number(params.get("limit") ?? "1000"));
    return route.fulfill({
      json: {
        quads: Array.from({ length: count }, (_, i) => ({
          subject: `urn:s${i}`,
          predicate: "urn:p",
          object: "o",
        })),
        nextOffset: count < FACTS ? count : undefined,
      },
    });
  });
  await page.goto(`/worlds/${WORLD_ID}/export`);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .json" }).click();
  const file = await readFile(await (await download).path(), "utf8");

  expect(JSON.parse(file).quads).toHaveLength(FACTS);
});
