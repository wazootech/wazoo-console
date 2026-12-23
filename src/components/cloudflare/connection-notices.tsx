"use client";

import { useGT } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";

/** ConnectionNotices lists what the person has to change in Cloudflare. */
export function ConnectionNotices({
  connection: { databaseObjects, oldWorkers },
}: {
  connection: CloudflareConnection;
}) {
  const gt = useGT();
  return (
    <>
      {databaseObjects?.length ? (
        <Notice
          text={gt("Added to the database, and not by Wazoo:")}
          names={databaseObjects}
        />
      ) : null}
      {oldWorkers?.length ? (
        <Notice
          text={gt(
            "Wazoo's key is not fully replaced: the old key still works in the Workers below. Sign in to Cloudflare again to finish, or delete them in the Cloudflare dashboard and check again.",
          )}
          names={oldWorkers}
        />
      ) : null}
    </>
  );
}

function Notice({ text, names }: { text: string; names: string[] }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-yellow-500">{text}</p>
      <ul className="list-disc pl-5">
        {names.map((name) => (
          <li key={name} className="break-words">
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
