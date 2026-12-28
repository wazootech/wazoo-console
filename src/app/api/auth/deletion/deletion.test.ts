import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getTokenCookieName } from "@/lib/session-cookie";
import {
  FakeCookieStore,
  harness,
  stubPlatform,
  validToken,
} from "@/test/route-harness";
import { DELETE } from "./route";

vi.mock("next/headers", () => import("@/test/next-headers-mock"));

const workosCookie = "wos-session";

beforeEach(() => {
  harness.cookies = new FakeCookieStore();
  harness.cookies.seed(getTokenCookieName(), validToken);
  harness.cookies.seed(workosCookie, "sealed");
  stubPlatform();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const confirm = () =>
  DELETE(
    new Request("https://console.test/api/auth/deletion", {
      method: "DELETE",
      body: JSON.stringify({ confirmationToken: "confirm-1" }),
    }),
  );

it("forgets the WorkOS session of a deleted account", async () => {
  expect((await confirm()).status).toBe(204);
  expect(harness.cookies.has(workosCookie)).toBe(false);
  expect(harness.cookies.get(getTokenCookieName())?.value).toBe("");
});

it("keeps both sessions when the deletion failed, so the person can retry", async () => {
  const platform = fetch;
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    init?.method === "DELETE"
      ? Response.json({ error: { message: "Try again." } }, { status: 502 })
      : platform(input, init),
  );
  const response = await confirm();
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: { message: "Try again." } });
  expect(harness.cookies.get(workosCookie)?.value).toBe("sealed");
  expect(harness.cookies.get(getTokenCookieName())?.value).toBe(validToken);
});
