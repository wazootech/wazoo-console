import { afterEach, expect, it, vi } from "vitest";
import * as proxy from "./[...path]/route";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "fixture" }) }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const BASE = "/v1/users/me/embedding-providers";
const KEY = JSON.stringify({ apiKey: "e2e-made-up-provider-key" });

it.each([
  ["GET", BASE, undefined],
  ["PUT", `${BASE}/openai`, KEY],
  ["PUT", `${BASE}/openrouter`, KEY],
  ["DELETE", `${BASE}/openai`, undefined],
  ["DELETE", `${BASE}/openrouter`, undefined],
] as const)("passes %s %s on to the API", async (method, path, body) => {
  vi.stubEnv("WAZOO_API_URL", "https://api.test");
  const api = vi.fn().mockResolvedValue(Response.json({}, { status: 503 }));
  vi.stubGlobal("fetch", api);
  const response = await proxy[method](
    new Request(`https://console.test${path}/`, { method, body }),
  );
  expect(response.status).toBe(503);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(api).toHaveBeenCalledWith(
    `https://api.test${path}`,
    expect.objectContaining({ method, body }),
  );
});

it("does not pass on other paths or providers", async () => {
  const api = vi.fn();
  vi.stubGlobal("fetch", api);
  const send = (method: "PUT" | "DELETE", path: string) =>
    proxy[method](new Request(`https://console.test${path}`, { method }));
  const answers = await Promise.all([
    send("PUT", BASE),
    send("PUT", `${BASE}/other`),
    send("DELETE", BASE),
    send("PUT", "/v1/worlds/one"),
  ]);
  expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
  expect(api).not.toHaveBeenCalled();
});
