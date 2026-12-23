import { afterEach, expect, it, vi } from "vitest";
import * as proxy from "./[...path]/route";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "fixture" }) }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const BASE = "/v1/users/me/cloudflare";

it.each([
  ["GET", BASE],
  ["DELETE", BASE],
  ["POST", `${BASE}/sign-in`],
  ["POST", `${BASE}/recheck`],
  ["POST", `${BASE}/finish`],
  ["POST", `${BASE}/start-empty`],
] as const)("passes %s %s on to the API", async (method, path) => {
  vi.stubEnv("WAZOO_API_URL", "https://api.test");
  const api = vi.fn().mockResolvedValue(Response.json({}, { status: 503 }));
  vi.stubGlobal("fetch", api);
  const body = method === "POST" ? "{}" : undefined;
  const response = await proxy[method](
    new Request(`https://console.test${path}/`, { method, body }),
  );
  expect(response.status).toBe(503);
  expect(api).toHaveBeenCalledWith(
    `https://api.test${path}`,
    expect.objectContaining({ method, body }),
  );
});

it("does not pass on other Cloudflare paths", async () => {
  const api = vi.fn();
  vi.stubGlobal("fetch", api);
  const url = `https://console.test${BASE}`;
  const answers = await Promise.all([
    proxy.GET(new Request(`${url}/sign-in`)),
    proxy.POST(new Request(url, { method: "POST" })),
  ]);
  expect(answers.map(({ status }) => status)).toEqual([404, 404]);
  expect(api).not.toHaveBeenCalled();
});
