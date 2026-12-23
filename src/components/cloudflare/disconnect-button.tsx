"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import {
  disconnectCloudflare,
  type CloudflareConnection,
} from "@/lib/cloudflare/connection";
import { ConfirmDialog } from "./confirm-dialog";
import { RemainingResources } from "./remaining-resources";

/** DisconnectButton removes Wazoo's key, after a confirmation. */
export function DisconnectButton({
  connection,
  reload,
}: {
  connection: CloudflareConnection;
  reload: () => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {gt("Disconnect")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={gt("Disconnect Cloudflare?")}
        confirmLabel={gt("Disconnect")}
        action={disconnectCloudflare}
        reload={reload}
      >
        <p className="text-sm">
          {connection.state === "DATABASE_LOST"
            ? gt(
                "Wazoo deletes its key to your Cloudflare account. To use your worlds again, restore the database in Cloudflare first, then connect the same account. A deleted database can be restored within 7 days after it was deleted.",
              )
            : connection.worldCount > 0
              ? gt(
                  "Wazoo deletes its key and can no longer open your worlds in Cloudflare. To use them again, connect the same account.",
                )
              : gt("Wazoo deletes its key to your Cloudflare account.")}
        </p>
        <RemainingResources connection={connection} />
      </ConfirmDialog>
    </>
  );
}
