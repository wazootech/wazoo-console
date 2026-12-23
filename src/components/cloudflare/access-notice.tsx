"use client";

import { useGT } from "gt-next";

/**
 * AccessNotice is the Console's own form of the API's `accessNotice`, so that
 * it can be translated. The journey test cloudflare-text.spec.ts fails when
 * the API's text changes: then compare this one with it.
 */
export function AccessNotice() {
  const gt = useGT();
  return (
    <div className="space-y-2 text-sm">
      <p>
        {gt(
          "Wazoo could not confirm that its access to your Cloudflare account ended. During the setup, Wazoo has permission for every Worker and every D1 database in the account you chose. It gives this permission up when the setup ends. To be sure, revoke Wazoo in Cloudflare.",
        )}
      </p>
      <p>
        {gt(
          "If you use a separate Cloudflare account for Wazoo, the permission covers only what is in that account.",
        )}
      </p>
      <a
        href="https://dash.cloudflare.com/?to=/profile/access-management/authorization"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4"
      >
        {gt("Revoke Wazoo in Cloudflare (new tab)")}
      </a>
    </div>
  );
}
