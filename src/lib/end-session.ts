import { cookies } from "next/headers";

import { getApiBaseUrl } from "./server-auth";
import { clearTokenCookies, getTokenCookieName } from "./session-cookie";

/** endSession clears local cookies even if platform revocation fails. */
export async function endSession() {
  const store = await cookies();
  const token = store.get(getTokenCookieName())?.value;
  if (token) {
    try {
      const response = await fetch(`${await getApiBaseUrl()}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        redirect: "manual",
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
}
