"use client";

import { useGT, useLocale } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { CopyButton } from "@/components/copy-button";

/** ConnectionDetails lists the account and what Wazoo created in it. */
export function ConnectionDetails({
  connection,
}: {
  connection: CloudflareConnection;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { resources, databaseBytes } = connection;
  const databaseId = gt("D1 database ID");
  const megabytes = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 1,
  });
  const rows: Array<[string, string | null | undefined]> = [
    [gt("Cloudflare account"), connection.accountName ?? connection.accountId],
    [gt("Worlds stored there"), String(connection.worldCount)],
    [gt("D1 database"), resources?.databaseName],
    [databaseId, resources?.databaseId],
    [
      gt("Database size"),
      databaseBytes === null ? null : megabytes.format(databaseBytes / 1e6),
    ],
    [gt("Worker"), resources?.workerNames.join(", ")],
    [gt("Vectorize index"), resources?.indexName],
  ];
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([name, value]) =>
        value ? (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words text-right">
              {value}
              {name === databaseId ? (
                <CopyButton text={value} label={gt("Copy the database ID")} />
              ) : null}
            </dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
