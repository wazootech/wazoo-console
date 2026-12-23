"use client";

import { useGT, useLocale } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { signInHelps } from "@/lib/cloudflare/sign-in-helps";
import { AccessNotice } from "./access-notice";
import { RestoreHelp } from "./restore-help";
import { faultOf, UNFINISHED, unreplacedIn } from "./state-text";

/** ConnectionNotices lists what is left to do, in Cloudflare or by Wazoo. */
export function ConnectionNotices({
  connection,
}: {
  connection: CloudflareConnection;
}) {
  const { accessUnconfirmedTime, databaseObjects, oldWorkers, problem, state } =
    connection;
  const unreplaced = unreplacedIn(connection);
  const unused = connection.resources?.unusedDatabaseNames;
  const gt = useGT();
  const locale = useLocale();
  const fault = faultOf({ problem });
  return (
    <>
      <RestoreHelp connection={connection} />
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
      {state === "DISCONNECTED" && oldWorkers?.length ? (
        <Notice
          text={gt(
            "Wazoo no longer uses these Workers. If they are still in Cloudflare, you can delete them there. Your worlds are in the database, not in the Workers.",
          )}
          names={oldWorkers}
          quiet
        />
      ) : null}
      {unreplaced.length > 0 ? (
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
          names={unreplaced}
        />
      ) : null}
    </>
  );
}

function Notice({
  text,
  names,
  quiet = false,
}: {
  text: string;
  names: string[];
  /** quiet is for what needs no action. */
  quiet?: boolean;
}) {
  return (
    <div className="space-y-2 text-sm">
      <p className={quiet ? "text-muted-foreground" : "text-yellow-500"}>
        {text}
      </p>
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
