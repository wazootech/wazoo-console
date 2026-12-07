// Stand-in for the `next/headers` module in route tests; see route-harness.ts.
import { harness, type FakeCookieStore } from "./route-harness";

export async function cookies(): Promise<FakeCookieStore> {
  return harness.cookies;
}

export async function headers(): Promise<Headers> {
  return new Headers({ host: "console.test" });
}
