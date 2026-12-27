"use client";

import { useGT } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { CopyButton } from "@/components/copy-button";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * RestoreHelp says how to get the database back in Cloudflare. When the Worker
 * or its database doesn't answer, Wazoo can't know whether the database was deleted, but the
 * days to restore it may be running.
 */
export function RestoreHelp({
  connection: { state, problem, resources },
}: {
  connection: CloudflareConnection;
}) {
  const gt = useGT();
  const lost = state === "DATABASE_LOST";
  const silent =
    state === "UNREACHABLE" &&
    (problem?.code === "CLOUDFLARE_WORKER_UNREACHABLE" ||
      problem?.code === "CLOUDFLARE_DATABASE_UNREACHABLE");
  if (!lost && !silent) return null;

  const id = resources?.databaseId;
  // It goes into a terminal, so nothing else than an ID may get there.
  const command =
    id && UUID.test(id) ? `npx cf@latest d1 undelete ${id}` : null;
  return (
    <div className="space-y-2 text-sm">
      {silent ? (
        <p>
          {gt(
            "If you deleted the Wazoo database, you can restore it in Cloudflare within 7 days after it was deleted. Then check again.",
          )}
        </p>
      ) : null}
      {command ? (
        <>
          <p>
            {gt("To restore a deleted database, run this in your terminal:")}
          </p>
          <div className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
            <code className="min-w-0 flex-1 break-all font-mono text-xs">
              {command}
            </code>
            <CopyButton text={command} label={gt("Copy the command")} />
          </div>
        </>
      ) : null}
      {lost ? (
        <p className="text-muted-foreground">
          {command
            ? gt(
                "If a database with this ID is still in your Cloudflare account, and you didn't just restore it, it was emptied, not deleted. This command changes nothing then. Restore it with Time Travel in Cloudflare instead, and don't delete it.",
              )
            : gt(
                "If the database was only emptied, restore it with Time Travel in Cloudflare, and don't delete it.",
              )}
        </p>
      ) : null}
    </div>
  );
}
