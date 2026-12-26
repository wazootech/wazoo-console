/** After these, a new sign-in to Cloudflare repairs or continues the setup. */
const HELPS = [
  // The API sent no code, for example because its answer was lost.
  "",
  "INTERNAL",
  "CLOUDFLARE_WORKER_UNREACHABLE",
  // For when it can't be restored: only a sign-in leads to "start empty".
  "CLOUDFLARE_DATABASE_UNREACHABLE",
  "CLOUDFLARE_WORKER_REFUSED",
  "CLOUDFLARE_WORKER_OUTDATED",
  "CLOUDFLARE_WORKER_UPDATING",
  "CLOUDFLARE_SIGN_IN_INVALID",
  "CLOUDFLARE_SIGN_IN_FAILED",
  "CLOUDFLARE_SIGN_IN_NEEDED",
  "CLOUDFLARE_ACCOUNT_MISMATCH",
  "CLOUDFLARE_NO_ACCOUNT",
  "CLOUDFLARE_PERMISSION_MISSING",
  "CLOUDFLARE_SUBDOMAIN_MISSING",
  "CLOUDFLARE_LIMIT_REACHED",
  "CLOUDFLARE_NAME_TAKEN",
  "CLOUDFLARE_DATABASE_UNCLEAR",
  "CLOUDFLARE_TOO_MANY_DATABASES",
  "CLOUDFLARE_SETUP_FAILED",
  "CLOUDFLARE_SETUP_INTERRUPTED",
  "CLOUDFLARE_SETUP_RUNNING",
  "WORLDS_UNAVAILABLE",
  "RESOURCE_EXHAUSTED",
];

/**
 * signInHelps is false for the limits of the person's Cloudflare plan, and for a
 * code that this Console doesn't know: it must not advise what may not help.
 */
export const signInHelps = (code: string) => HELPS.includes(code);
