"use server";

import { cookies, headers } from "next/headers";
import { signOut } from "@workos-inc/authkit-nextjs";
import { getApiBaseUrl } from "./server-auth";
import { clearTokenCookies, getTokenCookieName } from "./session-cookie";

/** endSession signs out through a POST-only Next server action. */
export async function endSession() {
  const request = await headers();
  const origin = request.get("origin");
  if (!origin || new URL(origin).host !== request.get("host")) {
    throw new Error("Invalid logout origin");
  }
  const store = await cookies();
  const token = store.get(getTokenCookieName())?.value;
  if (token) {
    try {
      const response = await fetch(`${await getApiBaseUrl()}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok && response.status !== 401)
        console.error("Session revocation failed", response.status);
    } catch {
      console.error("Session revocation unavailable");
    }
  }
  clearTokenCookies(store);
  await signOut({ returnTo: new URL("/sign-in", origin).href });
}
