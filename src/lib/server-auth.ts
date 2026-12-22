import type { User } from "@wazootech/client";
import { getPreviewApiUrl } from "./preview-api-server";

export const ageCookieName = "wazoo_age_confirmed";
export const countryCookieName = "wazoo_country";

export async function getApiBaseUrl(): Promise<string> {
  return (
    (await getPreviewApiUrl()) ??
    process.env.WAZOO_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "https://api.wazoo.dev"
  );
}

export async function fetchUser(token: string): Promise<User | null> {
  const response = await fetch(`${await getApiBaseUrl()}/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
    redirect: "manual",
    cache: "no-store",
  });

  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Session check unavailable");

  const body = (await response.json()) as { user?: User };
  if (!body.user) throw new Error("Invalid session response");
  return body.user;
}

export async function mintPlatformToken(options: {
  email: string;
  displayName: string | null;
  ageConfirmed?: boolean;
  /** ISO 3166-1 alpha-2; the platform needs it for a new account. */
  country?: string;
}): Promise<string> {
  const adminToken = process.env.WAZOO_PLATFORM_ADMIN_TOKEN;
  if (!adminToken) {
    throw new Error("WAZOO_PLATFORM_ADMIN_TOKEN is required for WorkOS login.");
  }

  const response = await fetch(`${await getApiBaseUrl()}/v1/auth/workos`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(options),
    signal: AbortSignal.timeout(10000),
    redirect: "manual",
    cache: "no-store",
  });

  const body = (await response.json().catch(() => ({}))) as {
    token?: string;
    error?: { code?: string; message?: string };
  };

  if (!response.ok || !body.token) {
    const err = new Error(
      body.error?.message ?? "Could not create console session.",
    );
    (err as Error & { code?: string }).code = body.error?.code;
    throw err;
  }

  return body.token;
}

export function getDisplayName(options: {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
}): string {
  return (
    [options.firstName, options.lastName].filter(Boolean).join(" ") ||
    options.email
  );
}
