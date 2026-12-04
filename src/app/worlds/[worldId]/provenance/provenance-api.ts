import { callWorld } from "@/lib/call-world";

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
