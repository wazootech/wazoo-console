"use client";

import { useGT } from "gt-next";
import { CopyButton } from "./copy-button";

/** RestoreCommand is what brings a deleted database back in Cloudflare. */
export function RestoreCommand({ databaseId }: { databaseId: string }) {
  const gt = useGT();
  const command = `npx cf@latest d1 undelete ${databaseId}`;
  return (
    <div className="space-y-2 text-sm">
      <p>{gt("To restore a deleted database, run this in your terminal:")}</p>
      <div className="flex items-center gap-2 rounded-md border px-3 py-2">
        <code className="min-w-0 flex-1 break-all font-mono text-xs">
          {command}
        </code>
        <CopyButton text={command} label={gt("Copy the command")} />
      </div>
      <p className="text-muted-foreground">
        {gt(
          "If the database is still in your Cloudflare account, it was emptied, not deleted, and this command changes nothing. Restore it with Time Travel in Cloudflare instead, and don't delete it.",
        )}
      </p>
    </div>
  );
}
