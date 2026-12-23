"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import {
  startCloudflareEmpty,
  type CloudflareConnection,
} from "@/lib/cloudflare/connection";
import { useApiQuery } from "@/lib/use-api-query";
import { listWorldIdentities } from "@/lib/world-identity";
import { ConfirmDialog } from "./confirm-dialog";
import { ProblemNotice } from "./problem-notice";
import { useCloudflareSignIn } from "./use-cloudflare-sign-in";

/** StartEmptyButton gives up the lost worlds, after a confirmation. */
export function StartEmptyButton({
  connection: { worldCount },
  reload,
}: {
  connection: CloudflareConnection;
  reload: () => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const worlds = useApiQuery(listWorldIdentities);
  const listed = worlds.data?.data;
  const lost = (listed ?? []).filter(
    (world) => world.storageLocation === "CLOUDFLARE",
  );
  // The count and the list come from two services, so they can differ.
  const unlisted = worldCount - lost.length;
  const namesMissing =
    !listed || listed.some(({ storageLocation }) => !storageLocation);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {gt("Start empty")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={gt("Give up the lost worlds?")}
        confirmLabel={gt("Give up the worlds and start empty")}
        action={(client) => startCloudflareEmpty(client, worldCount)}
        reload={() => {
          worlds.reload();
          reload();
        }}
        remedy={{ CLOUDFLARE_LOOK_NEEDED: <ConnectAgain /> }}
      >
        <p className="text-sm">
          {gt(
            "You can still restore the database in Cloudflare, a deleted one within 7 days after it was deleted. If you start empty instead, you give up these worlds for good, also if you restore the database later.",
          )}
        </p>
        <p className="text-sm">
          {gt(
            "Wazoo removes these worlds from your account and uses an empty database. Worlds to give up: {count}",
            { count: worldCount },
          )}
        </p>
        <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm">
          {lost.map(({ id, displayName }) => (
            <li key={id} className="break-words">
              {displayName}
            </li>
          ))}
        </ul>
        {!worlds.loading && unlisted > 0 ? (
          <p className="text-sm">
            {namesMissing
              ? gt("Wazoo can't show the names of all these worlds now.")
              : gt("Not in your list of worlds: {count}", {
                  count: unlisted,
                })}
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

function ConnectAgain() {
  const gt = useGT();
  const { leave, leaving, problem } = useCloudflareSignIn();
  return (
    <>
      {problem ? <ProblemNotice problem={problem} /> : null}
      <Button onClick={() => leave({})} disabled={leaving}>
        {gt("Connect Cloudflare again")}
      </Button>
    </>
  );
}
