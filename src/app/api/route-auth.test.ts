// Every route under src/app/api that acts for a user must refuse a request
// without a valid session cookie before it calls the platform API. Routes are
// discovered from the file system, so a new route is covered automatically:
// it either passes these checks or is added to PUBLIC_ROUTES with a reason.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTokenCookieName } from "@/lib/session-cookie";
import {
  FakeCookieStore,
  actingCalls,
  harness,
  invalidToken,
  stubPlatform,
  validToken,
  type PlatformCall,
} from "@/test/route-harness";

vi.mock("next/headers", () => import("@/test/next-headers-mock"));

/**
 * Routes that deliberately answer without a session, keyed by their path
 * under src/app/api. Each needs a reason; a key with no route file fails.
 */
const PUBLIC_ROUTES: Record<string, string> = {
  // Test-only login, mounted only when E2E_AUTH_BYPASS_ENABLED is exactly
  // "true"; bypass/route.test.ts pins that gate.
  "auth/logout": "allows expired sessions to sign out",
  "auth/bypass": "flag-gated login",
  // Starts WorkOS sign-in, so it runs before any session exists.
  "auth/sign-in": "starts sign-in",
  // Liveness probe for monitors and the deploy canary.
  health: "liveness probe",
};

const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type HttpMethod = (typeof methods)[number];

/** The second argument Next passes a route handler. */
interface RouteContext {
  params: Promise<Record<string, string>>;
}
type RouteHandler = (
  request: Request,
  context: RouteContext,
) => Promise<Response>;

/** One exported handler of one discovered route. */
interface RouteCase {
  route: string;
  method: HttpMethod;
  handler: RouteHandler;
}

const apiDir = fileURLToPath(new URL(".", import.meta.url));

function discoverRoutes(): string[] {
  return readdirSync(apiDir, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file === "route.ts" || file.endsWith("/route.ts"))
    .map((file) => file.slice(0, -"/route.ts".length))
    .sort();
}

async function loadCases(routes: string[]): Promise<RouteCase[]> {
  const cases: RouteCase[] = [];
  for (const route of routes) {
    const file = pathToFileURL(join(apiDir, route, "route.ts")).href;
    const mod: Record<string, unknown> = await import(/* @vite-ignore */ file);
    for (const method of methods) {
      const handler = mod[method];
      if (typeof handler === "function") {
        cases.push({ route, method, handler: handler as RouteHandler });
      }
    }
  }
  return cases;
}

function contextFor(route: string): RouteContext {
  const params: Record<string, string> = {};
  for (const match of route.matchAll(/\[([^\]]+)\]/g)) {
    params[match[1]] = `test-${match[1]}`;
  }
  return { params: Promise.resolve(params) };
}

function call(c: RouteCase): Promise<Response> {
  const hasBody = c.method !== "GET";
  const request = new Request(`https://console.test/api/${c.route}`, {
    method: c.method,
    headers: { "Content-Type": "application/json" },
    body: hasBody
      ? JSON.stringify({ confirmationToken: "confirm-1" })
      : undefined,
  });
  return c.handler(request, contextFor(c.route));
}

const allRoutes = discoverRoutes();
const guardedRoutes = allRoutes.filter((route) => !(route in PUBLIC_ROUTES));
const cases = await loadCases(guardedRoutes);
const label = (c: RouteCase) => `${c.method} /api/${c.route}`;

let platform: PlatformCall[];

beforeEach(() => {
  harness.cookies = new FakeCookieStore();
  platform = stubPlatform();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("route discovery", () => {
  it("finds the session-guarded routes", () => {
    expect(guardedRoutes).toContain("auth/session");
    expect(guardedRoutes).toContain("worlds/[worldId]/billing/cancel");
    expect(cases.length).toBeGreaterThanOrEqual(guardedRoutes.length);
  });

  it("lists only public routes that exist", () => {
    for (const route of Object.keys(PUBLIC_ROUTES)) {
      expect(allRoutes, `stale PUBLIC_ROUTES entry ${route}`).toContain(route);
    }
  });

  it("finds a handler in every guarded route file", () => {
    for (const route of guardedRoutes) {
      expect(
        cases.some((c) => c.route === route),
        route,
      ).toBe(true);
    }
  });
});

describe.each(cases.map((c) => [label(c), c] as const))("%s", (_name, c) => {
  it("answers 401 without a session cookie and calls no platform API", async () => {
    const response = await call(c);
    expect(response.status).toBe(401);
    expect(platform).toEqual([]);
  });

  it("answers 401 for a cookie the platform rejects, before acting", async () => {
    harness.cookies.seed(getTokenCookieName(), invalidToken);
    const response = await call(c);
    expect(response.status).toBe(401);
    expect(actingCalls(platform)).toEqual([]);
  });

  it("succeeds with a valid session (the checks above are not vacuous)", async () => {
    harness.cookies.seed(getTokenCookieName(), validToken);
    const response = await call(c);
    expect(response.status).toBeLessThan(400);
    if (c.route === "auth/session") {
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(Object.keys(await response.json())).toEqual(["user"]);
    }
  });
});
