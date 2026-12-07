// Test doubles for calling App Router route handlers directly: a cookie store
// standing in for `next/headers`, and a `fetch` standing in for the platform
// API. Test files wire them in with
// `vi.mock("next/headers", () => import("@/test/next-headers-mock"))`.
import { vi } from "vitest";

/** The platform token the fake platform accepts at `/v1/users/me`. */
export const validToken = "valid-platform-token";
/** A token the fake platform rejects, like an expired or revoked one. */
export const invalidToken = "revoked-platform-token";

export const testApiBaseUrl = "https://platform.test";
export const userProfilePath = "/v1/users/me";

/** One cookie as `cookies().get()` returns it. */
export interface FakeCookie {
  name: string;
  value: string;
}

/** The subset of Next's request cookie store the routes use. */
export class FakeCookieStore {
  private readonly values = new Map<string, string>();
  readonly set = vi.fn((name: string, value: string) => {
    this.values.set(name, value);
  });
  readonly delete = vi.fn((name: string) => {
    this.values.delete(name);
  });

  seed(name: string, value: string): void {
    this.values.set(name, value);
  }

  get(name: string): FakeCookie | undefined {
    const value = this.values.get(name);
    return value === undefined ? undefined : { name, value };
  }

  has(name: string): boolean {
    return this.values.has(name);
  }
}

/** Mutable per-test state shared with the `next/headers` mock. */
export const harness = { cookies: new FakeCookieStore() };

/** One request the code under test sent to the platform. */
export interface PlatformCall {
  method: string;
  url: URL;
  authorization: string | null;
}

/** The session check: `GET /v1/users/me`, which reads but never acts. */
function isSessionCheck(call: PlatformCall): boolean {
  return call.method === "GET" && call.url.pathname === userProfilePath;
}

function bearer(init: RequestInit | undefined): string | null {
  return new Headers(init?.headers).get("authorization");
}

/**
 * Replaces global `fetch` with a fake platform. `GET /v1/users/me` answers a
 * user for `validToken` and 401 otherwise; every other path answers 200 `{}`.
 * Returns the log of calls.
 */
export function stubPlatform(): PlatformCall[] {
  const calls: PlatformCall[] = [];
  const fake = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const call: PlatformCall = {
      method: (init?.method ?? "GET").toUpperCase(),
      url,
      authorization: bearer(init),
    };
    calls.push(call);
    if (isSessionCheck(call)) {
      const { authorization } = call;
      return authorization === `Bearer ${validToken}`
        ? Response.json({ user: { uid: "user-1", email: "user@test" } })
        : Response.json(
            { error: { message: "Unauthorized" } },
            { status: 401 },
          );
    }
    return Response.json({});
  };
  vi.stubGlobal("fetch", vi.fn(fake));
  vi.stubEnv("NEXT_PUBLIC_API_URL", testApiBaseUrl);
  vi.stubEnv("WAZOO_PREVIEW", "");
  return calls;
}

/** Calls other than the session check: acting for the user. */
export function actingCalls(calls: PlatformCall[]): PlatformCall[] {
  return calls.filter((call) => !isSessionCheck(call));
}
