"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { ConfirmDialog } from "@/components/cloudflare/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  removeEmbeddingKey,
  type EmbeddingProvider,
} from "@/lib/embedding-keys";
import { KeyProblem } from "./key-problem";

/** RemoveKeyButton deletes the stored key, after a confirmation. */
export function RemoveKeyButton({
  provider,
  onRemoved,
}: {
  provider: EmbeddingProvider;
  /** onRemoved gets false when there was no key to remove. */
  onRemoved: (removed: boolean) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const names = { provider: provider.name };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {gt("Remove key")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={gt("Remove your {provider} key?", names)}
        confirmLabel={gt("Remove key")}
        action={(client) => removeEmbeddingKey(client, provider.id)}
        reload={({ data }) => {
          if (data !== undefined) onRemoved(data);
        }}
        problemNotice={({ code }) => (
          <KeyProblem
            code={code}
            text={gt(
              "Wazoo could not confirm that the key was removed. Try again in a minute.",
            )}
          />
        )}
      >
        <p className="text-sm">
          {gt(
            "Search by meaning stops in every world that uses a model from {provider}. These worlds go back to keyword search and keep all of their data. To turn search by meaning on again, save a new key and reindex each world.",
            names,
          )}
        </p>
        <p className="text-sm">
          {gt(
            "Wazoo deletes the stored key. For up to a minute, searches can still use it. To stop its use at once, also revoke the key at {provider}.",
            names,
          )}
        </p>
      </ConfirmDialog>
    </>
  );
}
