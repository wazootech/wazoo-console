"use client";

import { useGT, useLocale } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { signInHelps } from "@/lib/cloudflare/sign-in-helps";
import { AccessNotice } from "./access-notice";
import { RestoreCommand } from "./restore-command";
import { faultOf, UNFINISHED } from "./state-text";

/** ConnectionNotices lists what is left to do, in Cloudflare or by Wazoo. */
export function ConnectionNotices({
  connection,
}: {
  connection: CloudflareConnection;
}) {
  const { accessUnconfirmedTime, databaseObjects, oldWorkers, problem } =
    connection;
  const lostId =
    connection.state === "DATABASE_LOST" && connection.resources?.databaseId;
  const unused = connection.resources?.unusedDatabaseNames;
  const gt = useGT();
  const locale = useLocale();
  const fault = faultOf({ problem });
  return (
    <>
      {lostId ? <RestoreCommand databaseId={lostId} /> : null}
      {accessUnconfirmedTime ? (
        <div className="space-y-2 text-sm">
          <p className="text-yellow-500">
            {gt(
              "This is about your sign-in to Cloudflare on {date}. If you have revoked Wazoo since then, you have nothing left to do. The notice goes away after 30 days.",
              {
                date: new Date(accessUnconfirmedTime).toLocaleDateString(
                  locale,
                  { dateStyle: "long" },
                ),
              },
            )}
          </p>
          <AccessNotice />
        </div>
      ) : null}
      {problem?.code === UNFINISHED ? (
        <p className="text-sm">
          {gt(
            "Some of the lost worlds may still be in your list. Wazoo removes them by itself within a few hours.",
          )}
        </p>
      ) : null}
      {unused?.length ? (
        <Notice
          text={gt(
            "Wazoo made these empty databases and doesn't use them. You can delete them in Cloudflare:",
          )}
          names={unused}
        />
      ) : null}
      {databaseObjects?.length ? (
        <Notice
          text={gt("Added to the database, and not by Wazoo:")}
          names={databaseObjects}
        />
      ) : null}
      {oldWorkers?.length ? (
        <Notice
          text={
            fault && !signInHelps(fault.code)
              ? gt(
                  "Wazoo's key is not fully replaced: the old key may still work in the Workers below.",
                )
              : gt(
                  "Wazoo's key is not fully replaced: the old key may still work in the Workers below. Sign in to Cloudflare again to finish.",
                )
          }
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
