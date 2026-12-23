"use client";

import { useGT } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";

/** RemainingResources says what Wazoo leaves in Cloudflare, and how to remove it. */
export function RemainingResources({
  connection,
  everywhere = false,
}: {
  connection: CloudflareConnection;
  /** everywhere adds the accounts that were connected earlier. */
  everywhere?: boolean;
}) {
  const gt = useGT();
  const earlier = everywhere ? (connection.earlierAccounts ?? []) : [];
  const accounts = [connection, ...earlier];
  // Wazoo can't tell whether a lost database was deleted or only emptied. The
  // API doesn't name an empty one that Wazoo made since, as it may be in use.
  const databases = ({ accountId, resources }: (typeof accounts)[number]) => {
    const name = resources?.databaseName;
    const kept = [name, ...(resources?.unusedDatabaseNames ?? [])];
    const lost =
      connection.state === "DATABASE_LOST" &&
      accountId === connection.accountId;
    if (!name || !lost) {
      return kept.map((one) => one && `${gt("D1 database")}: ${one}`);
    }
    return [
      gt("D1 database: {name}, if it was not deleted", { name }),
      gt(
        "An empty D1 database whose name starts with wazoo-, if Wazoo made one after the loss",
      ),
    ];
  };
  const names = accounts.flatMap((one) =>
    [
      ...databases(one),
      ...(one.resources?.workerNames ?? []).map(
        (name) => `${gt("Worker")}: ${name}`,
      ),
      one.resources?.indexName &&
        `${gt("Vectorize index")}: ${one.resources.indexName}`,
    ]
      .filter((text) => !!text)
      .map((text) => ({
        key: `${one.accountId} ${text}`,
        text,
        account:
          accounts.length > 1 ? (one.accountName ?? one.accountId) : null,
      })),
  );
  if (names.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      <p>
        {gt("These stay in Cloudflare, where they can still cost you money:")}
      </p>
      <ul className="max-h-48 list-disc overflow-y-auto pl-5">
        {names.map(({ key, text, account }) => (
          <li key={key} className="break-words">
            {text}
            {account ? ` (${account})` : null}
          </li>
        ))}
      </ul>
      <p>
        {gt(
          "You can delete them in the Cloudflare dashboard. If you delete the database, the worlds in it are lost.",
        )}
      </p>
    </div>
  );
}
