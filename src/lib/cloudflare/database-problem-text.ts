import type { GTTranslationOptions } from "gt-next";

/** databaseProblemText is the part of problemText about the Wazoo database. */
export function databaseProblemText(
  gt: (s: string, o?: GTTranslationOptions) => string,
  code: string,
): string {
  switch (code) {
    case "CLOUDFLARE_DATABASE_MISMATCH":
      return gt(
        "The database in Cloudflare is an old copy, or belongs to another Wazoo connection. Restore its newest state in Cloudflare, then check again.",
      );
    case "CLOUDFLARE_DATABASE_UNREACHABLE":
      return gt(
        "The Wazoo database in your Cloudflare account was probably deleted: the Wazoo Worker there answers, but its database doesn't. If nobody deleted it, Cloudflare may have a disruption. Check again in a few minutes.",
      );
    case "CLOUDFLARE_DATABASE_LOST":
      return gt(
        "The Wazoo database was deleted or emptied in Cloudflare. Restore it there, under any name, then connect Cloudflare again. A deleted one can be restored within 7 days after it was deleted. If you start empty instead, you give up its worlds for good.",
      );
    case "CLOUDFLARE_DATABASE_CHANGED":
      return gt(
        "Someone changed the Wazoo database in your Cloudflare account, so Wazoo has stopped using it.",
      );
    case "CLOUDFLARE_LOOK_NEEDED":
      return gt(
        "Connect Cloudflare again first, so that Wazoo can look for the old database once more. Then start empty within 15 minutes.",
      );
    case "CLOUDFLARE_LOST_WORLDS_CHANGED":
      return gt("The number of lost worlds has changed. Check it again.");
    case "CLOUDFLARE_DATABASE_NOT_LOST":
      return gt("The database is there again. No world was given up.");
    case "CLOUDFLARE_DATABASE_UNCLEAR":
      return gt(
        "The Wazoo database is gone or empty. Your Cloudflare account has a copy of it, but Wazoo doesn't use a copy, because it can be older. Nothing was changed. Restore the original database, within 7 days if it was deleted, then connect Cloudflare again. If you can't, contact Wazoo before you delete the copy.",
      );
    case "CLOUDFLARE_TOO_MANY_DATABASES":
      return gt(
        "Too many databases in your Cloudflare account have a name like the Wazoo database, so Wazoo did not look through them. Nothing was changed. Delete those that you don't need, but none that may hold your worlds. Then connect Cloudflare again.",
      );
    default:
      return gt("Something went wrong. Try again in a minute.");
  }
}
