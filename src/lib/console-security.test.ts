import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { clearWorldTokens, wazooStorage } from "./wazoo-storage";
import { endSession } from "./end-session";
import { getTokenCookieName } from "./session-cookie";

const mock = vi.hoisted(() => ({
  signOut: vi.fn(),
  set: vi.fn(),
  origin: "https://console.test",
}));
vi.mock("@workos-inc/authkit-nextjs", () => ({ signOut: mock.signOut }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "console.test", origin: mock.origin }),
  cookies: async () => ({ get: () => ({ value: "fixture" }), set: mock.set }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  mock.origin = "https://console.test";
});

it("only binds preview workers to the preview service", () => {
  const config = readFileSync("wrangler.preview.jsonc", "utf8");
  const bindings = [
    ...config.matchAll(
      /"binding":\s*"WORKER_SELF_REFERENCE",\s*"service":\s*"([^"]+)"/g,
    ),
  ];
  expect(bindings.map((match) => match[1])).toEqual([
    "wazoo-console-preview",
    "wazoo-console-preview",
  ]);
});

it("keeps world tokens tab-local and removes them on logout", () => {
  function storage() {
    const values: Record<string, string> = {};
    return Object.assign(values, {
      setItem: (key: string, value: string) => {
        values[key] = value;
      },
      removeItem: (key: string) => {
        delete values[key];
      },
      getItem: (key: string) => values[key] ?? null,
    });
  }
  const localStorage = storage();
  vi.stubGlobal("window", { localStorage, sessionStorage: storage() });
  wazooStorage.set("world_tokens_test", "secret");
  expect(localStorage.getItem("wazoo_world_tokens_test")).toBeNull();
  expect(wazooStorage.get("world_tokens_test")).toBe("secret");
  clearWorldTokens(true);
  expect(wazooStorage.get("world_tokens_test")).toBeNull();
});

it("rejects sibling logout without touching the session", async () => {
  mock.origin = "https://sibling.test";
  await expect(endSession()).rejects.toThrow("Invalid logout origin");
  expect(mock.set).not.toHaveBeenCalled();
  expect(mock.signOut).not.toHaveBeenCalled();
});

it("revokes the cookie credential before signing out of WorkOS", async () => {
  vi.stubEnv("WAZOO_API_URL", "https://api.test");
  const revoke = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", revoke);
  await endSession();
  expect(revoke).toHaveBeenCalledWith(
    "https://api.test/v1/auth/logout",
    expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer fixture" },
      redirect: "error",
    }),
  );
  expect(mock.set).toHaveBeenCalledWith(
    getTokenCookieName(),
    "",
    expect.objectContaining({ expires: new Date(0) }),
  );
  expect(mock.signOut).toHaveBeenCalledWith({
    returnTo: "https://console.test/sign-in",
  });
});
