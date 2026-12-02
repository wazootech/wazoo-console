import { isUnrecognizedWorldTokenError } from "@/lib/world-token-errors";
import { getWorldsApiUrl, thrownMessage } from "@/lib/utils";

// Contract shape from POST /worlds/{id}/provenance (worlds-api#226): one row
// per event, newest first within a fact. A fact with no history has no `type`.
export interface ProvenanceRecord {
  factId: string;
  subject: string;
  predicate: string;
  object: string;
  graph?: string;
  type?: "write" | "remove";
  time?: string;
  writerKeyId?: string;
  writerName?: string;
  source?: string;
  replacesFactId?: string;
}

/** The most records one request may return. */
export const MAX_RECORDS = 100;

export interface ProvenanceFailure {
  error: string;
  invalidToken: boolean;
}
export type ProvenanceResult<T> =
  | { data: T; failure?: undefined }
  | { data?: undefined; failure: ProvenanceFailure };

async function callWorld<T>(
  worldId: string,
  token: string,
  method: "GET" | "PATCH" | "POST",
  path: string,
  body?: unknown,
): Promise<ProvenanceResult<T>> {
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

export function fetchProvenanceSetting(worldId: string, token: string) {
  return callWorld<{ provenance: boolean }>(worldId, token, "GET", "");
}

export function saveProvenanceSetting(
  worldId: string,
  token: string,
  provenance: boolean,
) {
  return callWorld<{ provenance: boolean }>(worldId, token, "PATCH", "", {
    provenance,
  });
}

/** Accepts an IRI as people paste it, with or without angle brackets. */
export function cleanIri(value: string): string {
  return value.trim().replace(/^<(.*)>$/, "$1");
}

export function fetchProvenance(
  worldId: string,
  token: string,
  lookup: { subject: string; predicate: string },
) {
  const { subject, predicate } = lookup;
  return callWorld<{ records: ProvenanceRecord[] }>(
    worldId,
    token,
    "POST",
    "/provenance",
    { subject, ...(predicate && { predicate }), limit: MAX_RECORDS },
  );
}
