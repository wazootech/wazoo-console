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
  // The count can have worlds that the list leaves out, such as deleted ones.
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
      >
        <p className="text-sm">
          {gt(
            "Wazoo removes these worlds from your account and uses a new, empty database. You can't undo this. Worlds to give up: {count}",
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
              : gt(
                  "Not in your list of worlds, for example because you deleted them: {count}",
                  {
                    count: unlisted,
                  },
                )}
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
