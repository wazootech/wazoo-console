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
  // A lost database may be gone, so it is not listed as something that stays.
  const lost =
    connection.state === "DATABASE_LOST" && connection.resources?.databaseName;
  const names = accounts.flatMap(({ accountId, accountName, resources }) =>
    [
      [
        gt("D1 database"),
        accountId === connection.accountId && lost
          ? null
          : resources?.databaseName,
      ],
      ...(resources?.unusedDatabaseNames ?? []).map((name) => [
        gt("D1 database"),
        name,
      ]),
      ...(resources?.workerNames ?? []).map((name) => [gt("Worker"), name]),
      [gt("Vectorize index"), resources?.indexName],
    ]
      .filter(([, name]) => name)
      .map(([kind, name]) => ({
        key: `${accountId} ${kind} ${name}`,
        text: `${kind}: ${name}`,
        account: accounts.length > 1 ? (accountName ?? accountId) : null,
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
