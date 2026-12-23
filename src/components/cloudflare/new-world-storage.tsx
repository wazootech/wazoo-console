"use client";

import type { ReactNode } from "react";
import { useGT } from "gt-next";
import { SettingsLink } from "./settings-link";
import { useCloudflare } from "./use-cloudflare";

const BROKEN = ["UNREACHABLE", "DATABASE_LOST", "DATABASE_CHANGED"];

/**
 * NewWorldStorage says where a new world goes, above the form in `children`.
 * While the person's Cloudflare is broken the API refuses new worlds, so the
 * reason takes the place of the form. The answer can come while the person
 * types: the form is always the same element, so that it keeps the name.
 */
export function NewWorldStorage({ children }: { children: ReactNode }) {
  const { connection } = useCloudflare();
  const broken = connection !== null && BROKEN.includes(connection.state);
  return (
    <div className="space-y-4">
      {connection ? <Place state={connection.state} broken={broken} /> : null}
      <div hidden={broken}>{children}</div>
    </div>
  );
}

function Place({ state, broken }: { state: string; broken: boolean }) {
  const gt = useGT();
  if (broken) {
    return (
      <>
        <p role="alert" className="text-sm">
          {gt(
            "You can't create a world now, because your Cloudflare connection doesn't work. Repair it in Settings first.",
          )}
        </p>
        <SettingsLink />
      </>
    );
  }
  // This can be a first setup or an update, and they store it differently.
  if (state === "SETTING_UP") return null;
  return (
    <p className="text-sm text-muted-foreground">
      {state === "CONNECTED"
        ? gt("This world will be stored in your Cloudflare account.")
        : gt("This world will be stored by Wazoo.")}
    </p>
  );
}
