// POST /api/auth/bypass mints a console session from a platform token with no
// password. It must stay off (404, no cookie) unless the runtime variable
// E2E_AUTH_BYPASS_ENABLED is exactly "true", and no deploy config may set it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FakeCookieStore,
  harness,
  stubPlatform,
  validToken,
  type PlatformCall,
} from "@/test/route-harness";
import { POST } from "./route";

vi.mock("next/headers", () => import("@/test/next-headers-mock"));

const flag = "E2E_AUTH_BYPASS_ENABLED";

function bypassRequest(): Request {
  return new Request("https://console.test/api/auth/bypass", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: validToken }),
  });
}

let platform: PlatformCall[];

beforeEach(() => {
  harness.cookies = new FakeCookieStore();
  platform = stubPlatform();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("bypass gate", () => {
  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["false", "false"],
    ["1", "1"],
    ["TRUE", "TRUE"],
    ["yes", "yes"],
    ["padded", " true "],
  ])(
    "answers 404 and sets no cookie when the flag is %s",
    async (_name, value) => {
      vi.stubEnv(flag, value);
      const response = await POST(bypassRequest());
      expect(response.status).toBe(404);
      expect(harness.cookies.set).not.toHaveBeenCalled();
      expect(platform).toEqual([]);
    },
  );

  it('signs in when the flag is exactly "true" (the gate above is not vacuous)', async () => {
    vi.stubEnv(flag, "true");
    const response = await POST(bypassRequest());
    expect(response.status).toBe(200);
    expect(harness.cookies.set).toHaveBeenCalledOnce();
  });
});

const repoRoot = fileURLToPath(new URL("../../../../../", import.meta.url));

/** Config that reaches a deployed Worker or a CI run, relative to the repo root. */
function deployConfigFiles(): string[] {
  const root = readdirSync(repoRoot).filter((file) =>
    /^wrangler.*\.(jsonc?|toml)$/.test(file),
  );
  const workflows = readdirSync(join(repoRoot, ".github/workflows")).map(
    (file) => `.github/workflows/${file}`,
  );
  return [
    ...root,
    ...workflows,
    ".env.production.example",
    "Dockerfile",
    "open-next.config.ts",
    "next.config.ts",
    "package.json",
  ];
}

describe("deploy config", () => {
  it(`never sets ${flag}`, () => {
    const files = deployConfigFiles();
    expect(files).toContain("wrangler.jsonc");
    expect(files).toContain("wrangler.preview.jsonc");
    expect(files).toContain(".github/workflows/ci.yml");
    for (const file of files) {
      const path = join(repoRoot, file);
      expect(existsSync(path), `${file} is listed but missing`).toBe(true);
      expect(readFileSync(path, "utf8"), file).not.toContain(flag);
    }
  });
});
