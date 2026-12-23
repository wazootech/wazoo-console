import type { GTTranslationOptions } from "gt-next";

/**
 * problemText says what went wrong and what to do, in the person's language.
 * Each known code has a literal gt call, so that the extractor finds it.
 */
export function problemText(
  gt: (s: string, o?: GTTranslationOptions) => string,
  code: string,
): string {
  switch (code) {
    case "CLOUDFLARE_DAILY_LIMIT":
      return gt(
        "Your Cloudflare plan's limit for today is used up. Wait until 00:00 UTC, or move to a paid Cloudflare plan.",
      );
    case "CLOUDFLARE_ROWS_READ_LIMIT":
      return gt(
        "The D1 databases in your Cloudflare account can read no more rows today. The limit resets at 00:00 UTC. A paid Cloudflare Workers plan has no daily limit.",
      );
    case "CLOUDFLARE_ROWS_WRITTEN_LIMIT":
      return gt(
        "The D1 databases in your Cloudflare account can write no more rows today. The limit resets at 00:00 UTC. A paid Cloudflare Workers plan has no daily limit.",
      );
    case "CLOUDFLARE_DATABASE_FULL":
      return gt(
        "The Wazoo database in your Cloudflare account has reached its size limit. Delete facts that you don't need, or move to a paid Cloudflare Workers plan. A deleted world frees its space only after 30 days.",
      );
    case "CLOUDFLARE_STORAGE_FULL":
      return gt(
        "Your Cloudflare account has no D1 storage left. Delete other databases there that you don't need, or move to a paid Cloudflare Workers plan. Don't delete the Wazoo database: it holds your worlds.",
      );
    case "CLOUDFLARE_CHECK_FAILED":
      return gt(
        "Wazoo could not check the connection to Cloudflare. Try again later.",
      );
    case "CLOUDFLARE_WORKER_UNREACHABLE":
      return gt(
        "The Wazoo Worker in your Cloudflare account doesn't answer. A new Worker can take a few minutes. If this goes on, sign in to Cloudflare again to repair it.",
      );
    case "CLOUDFLARE_WORKER_REFUSED":
      return gt(
        "The Wazoo Worker in your Cloudflare account refuses Wazoo's key. Sign in to Cloudflare again to replace the key.",
      );
    case "CLOUDFLARE_WORKER_OUTDATED":
      return gt(
        "The Wazoo Worker in your Cloudflare account is too old. Sign in to Cloudflare again to update it.",
      );
    case "CLOUDFLARE_DATABASE_MISMATCH":
      return gt(
        "The database in Cloudflare is an old copy, or belongs to another Wazoo connection. Restore its newest state in Cloudflare, then check again.",
      );
    case "CLOUDFLARE_DATABASE_LOST":
      return gt(
        "The Wazoo database was deleted or emptied in Cloudflare. Restore it there, under any name, then connect Cloudflare again. A deleted one can be restored within 7 days after it was deleted. If you start empty instead, you give up its worlds for good.",
      );
    case "CLOUDFLARE_SIGN_IN_INVALID":
      return gt("This sign-in expired or was already used. Start again.");
    case "CLOUDFLARE_SIGN_IN_FAILED":
      return gt("The sign-in to Cloudflare failed. Try again in a minute.");
    case "CLOUDFLARE_ACCOUNT_MISMATCH":
      return gt(
        "This is not the Cloudflare account that holds your worlds. Sign in again and choose that account, or delete those worlds first.",
      );
    case "CLOUDFLARE_DISCONNECT_FIRST":
      return gt(
        "Another Cloudflare account is connected. Disconnect it before you connect this one.",
      );
    case "CLOUDFLARE_NO_ACCOUNT":
      return gt(
        "Wazoo got access to no Cloudflare account. Sign in again and choose an account on Cloudflare's page.",
      );
    case "CLOUDFLARE_PERMISSION_MISSING":
      return gt(
        "A permission that Wazoo needs is missing. Sign in again and allow access to Workers and D1. If you can't, ask an administrator of the Cloudflare account.",
      );
    case "CLOUDFLARE_SUBDOMAIN_MISSING":
      return gt(
        "This Cloudflare account has never used Workers. Open Workers & Pages in the Cloudflare dashboard once, so that Cloudflare creates your workers.dev address. Then try again.",
      );
    case "CLOUDFLARE_LIMIT_REACHED":
      return gt(
        "Your Cloudflare plan allows no more databases, search indexes or Workers. Delete one that you don't need, or move to a paid plan. Then try again.",
      );
    case "CLOUDFLARE_NAME_TAKEN":
      return gt(
        "Your Cloudflare account already has something with the name that Wazoo uses. Don't delete it: it may hold your worlds. Look at it in the Cloudflare dashboard, or use another Cloudflare account.",
      );
    case "CLOUDFLARE_SETUP_FAILED":
      return gt(
        "The setup stopped halfway. Try again: it continues where it stopped and creates nothing twice.",
      );
    case "CLOUDFLARE_SETUP_INTERRUPTED":
      return gt(
        "The setup was cut off. Sign in to Cloudflare again to continue it.",
      );
    case "CLOUDFLARE_SETUP_RUNNING":
      return gt("A setup is still running. Wait until it has finished.");
    case "CLOUDFLARE_DATABASE_CHANGED":
      return gt(
        "Someone changed the Wazoo database in your Cloudflare account, so Wazoo has stopped using it.",
      );
    case "CLOUDFLARE_SIGN_IN_NEEDED":
      return gt("Wazoo needs a new sign-in to Cloudflare for this.");
    case "CLOUDFLARE_LOOK_NEEDED":
      return gt(
        "Connect Cloudflare again first, so that Wazoo can look for the old database once more. Then start empty within 15 minutes.",
      );
    case "CLOUDFLARE_LOST_WORLDS_CHANGED":
      return gt("The number of lost worlds has changed. Check it again.");
    case "CLOUDFLARE_DATABASE_NOT_LOST":
      return gt("The database is there again. No world was given up.");
    case "CLOUDFLARE_NOT_AVAILABLE":
      return gt("Connecting a Cloudflare account is not available yet.");
    case "WORLDS_UNAVAILABLE":
      return gt("Wazoo can't check your worlds now. Try again in a minute.");
    case "RESOURCE_EXHAUSTED":
      return gt("Too many sign-ins. Try again in an hour.");
    case "CLOUDFLARE_SESSION_REQUIRED":
      return gt(
        "Your Wazoo session is older than this feature. Sign in to Wazoo again to change your Cloudflare connection.",
      );
    default:
      return gt("Something went wrong. Try again in a minute.");
  }
}
