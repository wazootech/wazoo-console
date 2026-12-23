import { expect, it, vi } from "vitest";
import { POST } from "./route";

const mock = vi.hoisted(() => ({
  getSignInUrl: vi.fn(async () => "https://w"),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: vi.fn(), delete: vi.fn() }),
}));
vi.mock("@workos-inc/authkit-nextjs", () => mock);
vi.mock("@/lib/redirect-uri", () => ({ originRedirectUri: () => undefined }));
vi.mock("@/lib/server-auth", () => ({
  ageCookieName: "age",
  countryCookieName: "country",
}));

it.each([
  ["cloudflare", { returnTo: "/settings/" }],
  ["https://evil.test", {}],
  [undefined, {}],
])("leads %s to a known place only", async (after, options) => {
  await POST(
    new Request("https://console.test/api/auth/sign-in/", {
      method: "POST",
      body: JSON.stringify({ ageConfirmed: true, after }),
    }),
  );
  expect(mock.getSignInUrl).toHaveBeenLastCalledWith(options);
});
