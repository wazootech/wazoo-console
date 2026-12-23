import { describe, expect, it } from "vitest";
import { problemText } from "./problem-text";

const english = (text: string) => text;

describe("problemText", () => {
  it("says how to continue a setup that was cut off", () => {
    expect(problemText(english, "CLOUDFLARE_SETUP_INTERRUPTED")).toContain(
      "Sign in to Cloudflare again to continue it",
    );
  });

  it("gives the real wait after too many sign-ins", () => {
    expect(problemText(english, "RESOURCE_EXHAUSTED")).toContain("in an hour");
  });
});
