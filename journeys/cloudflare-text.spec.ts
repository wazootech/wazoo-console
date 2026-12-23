import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { root, workDir } from "./harness/config";

// The Console shows its own translated text for the API's `accessNotice`. When
// this fails, compare src/components/cloudflare/access-notice.tsx with the
// API's new text, in both languages, and then change the copy here.
const KNOWN =
  "Wazoo could not confirm that its access to your Cloudflare account ended. To end it, sign in to Cloudflare, open https://dash.cloudflare.com/?to=/profile/access-management/authorization and revoke Wazoo.";

const api = process.env.WAZOO_API_DIR
  ? resolve(root, process.env.WAZOO_API_DIR)
  : join(workDir, "src/wazoo-api");

test("the API's text about Cloudflare access is the one we translated", () => {
  const openapi = readFileSync(join(api, "openapi/openapi.json"), "utf8");
  test.skip(
    !openapi.includes('"accessNotice"'),
    "The API in pins.json can't connect Cloudflare yet.",
  );
  const file = join(api, "src/lib/cloudflare/tokens.ts");
  expect(existsSync(file), `${file} has the text`).toBe(true);
  const text = /ACCESS_NOTICE =\s*"([^"]*)"/.exec(readFileSync(file, "utf8"));
  expect(text?.[1]).toBe(KNOWN);
});
