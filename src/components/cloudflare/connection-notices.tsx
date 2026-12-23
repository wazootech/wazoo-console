"use client";

import { useGT } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { UNFINISHED } from "./state-text";

/** ConnectionNotices lists what is left to do, in Cloudflare or by Wazoo. */
export function ConnectionNotices({
  connection: { databaseObjects, oldWorkers, problem },
}: {
  connection: CloudflareConnection;
}) {
  const gt = useGT();
  return (
    <>
      {problem?.code === UNFINISHED ? (
        <p className="text-sm">
          {gt(
            "Some of the lost worlds may still be in your list. Wazoo removes them by itself within a few hours.",
          )}
        </p>
      ) : null}
      {databaseObjects?.length ? (
        <Notice
          text={gt("Added to the database, and not by Wazoo:")}
          names={databaseObjects}
        />
      ) : null}
      {oldWorkers?.length ? (
        <Notice
          text={gt(
            "Wazoo's key is not fully replaced: the old key may still work in the Workers below. Sign in to Cloudflare again to finish.",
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
