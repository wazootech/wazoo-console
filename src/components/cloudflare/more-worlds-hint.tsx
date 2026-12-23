"use client";

import { useGT } from "gt-next";
import { SettingsLink } from "./settings-link";
import { useCloudflare } from "./use-cloudflare";

/** In these states, connecting is still ahead. */
const NOT_YET = ["NOT_CONNECTED", "SETUP_FAILED", "DISCONNECTED"];

/**
 * MoreWorldsHint tells a person who used up their place on our storage that
 * connecting Cloudflare makes room. It is empty where connecting is not
 * available, and for a person who already did.
 */
export function MoreWorldsHint() {
  const gt = useGT();
  const { connection } = useCloudflare();
  if (!connection || !NOT_YET.includes(connection.state)) return null;
  return (
    <div className="space-y-1 text-sm">
      <p>
        {gt(
          "To have up to 10 worlds, connect your own Cloudflare account. New worlds are then stored there.",
        )}
      </p>
      <SettingsLink />
    </div>
  );
}
