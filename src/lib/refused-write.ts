// Contract shape from the 422 of POST /worlds/{id}/import and /sparql
// (worlds-api#231). Only the first 20 violations are listed.
export interface ShaclViolation {
  focusNode: string;
  path?: string;
  value?: string;
  constraint: string;
  message: string;
}

export interface WorldsApiError {
  code?: string;
  message?: string;
  violationCount?: number;
  violations?: ShaclViolation[];
}

/** A write that the world's SHACL shapes refused, with what it got wrong. */
export class RefusedWriteError extends Error {
  readonly violations: ShaclViolation[];
  readonly total: number;

  constructor(message: string, violations: ShaclViolation[], total: number) {
    super(message);
    this.violations = violations;
    this.total = total;
  }
}

/** The error to throw for a failed write: with violations when the API lists them. */
export function writeError(message: string, error?: WorldsApiError): Error {
  const violations = error?.violations;
  return violations?.length
    ? new RefusedWriteError(
        message,
        violations,
        error?.violationCount ?? violations.length,
      )
    : new Error(message);
}
