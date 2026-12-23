// The WorkOS callback and the country a new account needs.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HandleAuthOptions } from "@workos-inc/authkit-nextjs";
import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { ageCookieName, countryCookieName } from "@/lib/server-auth";
import { getTokenCookieName } from "@/lib/session-cookie";
import { getSignupCountries } from "@/lib/signup-countries";
import { FakeCookieStore, harness, testApiBaseUrl } from "@/test/route-harness";
import { POST as startSignIn } from "../api/auth/sign-in/route";
import { GET as callback } from "./route";

vi.mock("next/headers", () => import("@/test/next-headers-mock"));
// Stands in for AuthKit: onSuccess runs, and what it throws goes to onError.
vi.mock("@workos-inc/authkit-nextjs", () => ({
  getSignInUrl: vi.fn(async () => "https://workos.test/authorize"),
  handleAuth: (options: HandleAuthOptions) => async () => {
    const user = { email: "person@example.test", emailVerified: true };
    try {
      await options.onSuccess?.({ user } as never);
      return new Response("signed in");
    } catch (error) {
      return options.onError?.({ error } as never);
    }
  },
}));

const platform = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

async function chooseThenReturn(country?: string) {
  await startSignIn(
    new Request("https://console.test/api/auth/sign-in/", {
      method: "POST",
      body: JSON.stringify({ ageConfirmed: true, country }),
    }),
  );
  expect(getSignInUrl).toHaveBeenCalled();
  return (await callback(undefined as never)) as Response;
}
const sent = () =>
  JSON.parse(String(platform.mock.lastCall?.[1].body)) as unknown;

beforeEach(() => {
  harness.cookies = new FakeCookieStore();
  platform.mockResolvedValue(Response.json({ token: "wzp_new" }));
  vi.stubGlobal("fetch", platform);
  vi.stubEnv("WAZOO_API_URL", testApiBaseUrl);
  vi.stubEnv("WAZOO_PLATFORM_ADMIN_TOKEN", "wzp_fixture");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("passes the chosen country to the platform, then forgets it", async () => {
  await chooseThenReturn("MX");
  expect(sent()).toMatchObject({ ageConfirmed: true, country: "MX" });
  expect(harness.cookies.get(getTokenCookieName())?.value).toBe("wzp_new");
  expect(harness.cookies.has(ageCookieName)).toBe(false);
  expect(harness.cookies.has(countryCookieName)).toBe(false);
});

it.each([undefined, "Mexico", "mx"])(
  "sends no country for %s, dropping an earlier choice",
  async (country) => {
    harness.cookies.seed(countryCookieName, "US");
    await chooseThenReturn(country);
    expect(sent()).not.toHaveProperty("country");
  },
);

it.each(["AGE_GATE_REQUIRED", "COUNTRY_REQUIRED", "COUNTRY_NOT_AVAILABLE"])(
  "sends the person back to finish on %s, keeping the age answer",
  async (code) => {
    platform.mockResolvedValue(
      Response.json({ error: { code } }, { status: 400 }),
    );
    const res = await chooseThenReturn();
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/sign-in/?error=unfinished");
    expect(harness.cookies.has(getTokenCookieName())).toBe(false);
    expect(harness.cookies.has(ageCookieName)).toBe(true);
  },
);

it("says that the alpha is full, and starts no session", async () => {
  platform.mockResolvedValue(
    Response.json({ error: { code: "ALPHA_FULL" } }, { status: 400 }),
  );
  const res = await chooseThenReturn("US");
  expect(res.status).toBe(303);
  expect(res.headers.get("location")).toBe("/sign-in/?error=full");
  expect(harness.cookies.has(getTokenCookieName())).toBe(false);
});

it("leaves the field out when the list cannot be read", async () => {
  platform.mockResolvedValue(new Response(null, { status: 404 }));
  expect(await getSignupCountries("en")).toBeNull();
  platform.mockRejectedValue(new Error("offline"));
  expect(await getSignupCountries("en")).toBeNull();
});
