import { isUnrecognizedWorldTokenError } from "@/lib/world-token-errors";
import { getWorldsApiUrl, thrownMessage } from "@/lib/utils";

export interface WorldFailure {
  error: string;
  invalidToken: boolean;
}
export type WorldResult<T> =
  | { data: T; failure?: undefined }
  | { data?: undefined; failure: WorldFailure };

/** Calls one world in the Worlds API with a world token. Never throws. */
export async function callWorld<T>(
  worldId: string,
  token: string,
  method: "GET" | "PATCH" | "POST",
  path: string,
  body?: unknown,
): Promise<WorldResult<T>> {
  try {
    const res = await fetch(
      `${getWorldsApiUrl()}/worlds/${encodeURIComponent(worldId)}${path}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      },
    );
    const json = await res.json().catch(() => null);
    if (res.ok && json) return { data: json as T };
    const error = json?.error?.message || `Request failed (${res.status})`;
    return {
      failure: {
        error,
        invalidToken: isUnrecognizedWorldTokenError(
          res.status,
          error,
          json?.error?.code,
        ),
      },
    };
  } catch (err) {
    return {
      failure: {
        error: thrownMessage(err) || "Network error",
        invalidToken: false,
      },
    };
  }
}
