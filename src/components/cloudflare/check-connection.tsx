"use client";

import type {
  CloudflareConnection,
  CloudflareProblem,
} from "@/lib/cloudflare/connection";
import { OutcomeView, type KnownOutcome } from "./outcome-view";
import { faultOf } from "./state-text";
import { useCloudflare } from "./use-cloudflare";

/**
 * outcomeOf reads the end of a setup from the connection. One that works can
 * be older than this sign-in, which may have expired or be another user's.
 */
function outcomeOf(
  connection: CloudflareConnection,
  { code, accessNotice }: CloudflareProblem,
): KnownOutcome {
  const { state } = connection;
  const problem = faultOf(connection);
  if (state === "SETTING_UP") return { kind: "finishing" };
  if (state === "CONNECTED" && !problem) {
    return { kind: "unsure", accessNotice };
  }
  return {
    kind: "failed",
    code: problem?.code ?? code,
    databaseCopies: problem?.databaseCopies,
    accessNotice,
  };
}

/**
 * CheckConnection follows a setup whose answer this page did not get.
 * `unknown` is what to show when the connection knows nothing better.
 */
export function CheckConnection({ unknown }: { unknown: CloudflareProblem }) {
  const { connection, checking } = useCloudflare();
  if (connection) {
    return <OutcomeView outcome={outcomeOf(connection, unknown)} />;
  }
  return (
    <OutcomeView
      outcome={
        checking ? { kind: "finishing" } : { ...unknown, kind: "failed" }
      }
    />
  );
}
