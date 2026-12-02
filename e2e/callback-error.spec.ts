import { expect, test } from "@playwright/test";

// A failed sign-in must not hand the error's internals to the browser. Both
// requests fail before the handler contacts WorkOS, so no credentials or open
// network are needed.

const generic = {
  error: { code: "SIGN_IN_FAILED", message: "Sign-in failed. Try again." },
};

const failures = {
  "without sign-in parameters": "/callback/",
  "without the sign-in cookie": "/callback/?code=not-a-code&state=not-a-state",
};

test.describe("sign-in callback errors", () => {
  for (const [name, path] of Object.entries(failures)) {
    test(`replies with a generic error ${name}`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(500);
      expect(await res.json()).toEqual(generic);
    });
  }
});
