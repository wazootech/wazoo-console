"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  finishCloudflareSignIn,
  type CloudflareAccount,
  type CloudflareConnection,
  type CloudflareProblem,
} from "@/lib/cloudflare/connection";
import { isUnauthorizedError } from "@/lib/quota-error";
import { faultOf } from "./state-text";

/** Outcome is how the return from Cloudflare ended, or how far it is. */
export type Outcome =
  | { kind: "finishing" }
  /** The answer is unknown, so the connection itself has to tell. */
  | (CloudflareProblem & { kind: "check" })
  | {
      kind: "connected";
      /** What is left to do, for example an update that isn't finished. */
      problem?: CloudflareProblem;
      accessNotice?: string;
      databaseRestored?: boolean;
    }
  /** A connection works, but maybe not because of this sign-in. */
  | { kind: "unsure"; accessNotice?: string }
  | { kind: "declined" }
  | (CloudflareProblem & { kind: "failed"; accounts?: CloudflareAccount[] });

/**
 * After these the setup may be running, or done: the page was loaded again and
 * the first load used the code, or the answer got lost on the way.
 */
const UNKNOWN = ["", "CLOUDFLARE_SIGN_IN_INVALID", "CLOUDFLARE_SETUP_RUNNING"];

export interface CallbackParams {
  state: string | null;
  code: string | null;
  /** Cloudflare's error. It is "access_denied" when the person declined. */
  error: string | null;
}

function before({ state, code, error }: CallbackParams): Outcome {
  if (error === "access_denied") return { kind: "declined" };
  if (error) return { kind: "failed", code: "CLOUDFLARE_SIGN_IN_FAILED" };
  if (state && code) return { kind: "finishing" };
  return { kind: "check", code: "CLOUDFLARE_SIGN_IN_INVALID" };
}

/** ended reads a setup that ran to its end. It can still not work. */
function ended(
  connection: CloudflareConnection,
  accessNotice?: string,
  databaseRestored?: boolean,
): Outcome {
  const { state, problem } = connection;
  if (state === "CONNECTED") {
    const left = faultOf(connection) ?? undefined;
    return { kind: "connected", problem: left, accessNotice, databaseRestored };
  }
  const code = problem?.code ?? "";
  return {
    kind: state === "SETTING_UP" ? "check" : "failed",
    code,
    accessNotice,
  };
}

/** useFinish sends the code from Cloudflare to the API, once per page load. */
export function useFinish(params: CallbackParams): Outcome {
  const { client, logout } = useAuth();
  const [outcome, setOutcome] = useState(() => before(params));
  const sent = useRef(false);
  const { state, code } = params;

  useEffect(() => {
    if (!client || !state || !code) return;
    if (outcome.kind !== "finishing" || sent.current) return;
    sent.current = true;
    void finishCloudflareSignIn(client, { state, code }).then((result) => {
      if (result.data) {
        const { connection, accessNotice, databaseRestored } = result.data;
        setOutcome(ended(connection, accessNotice, databaseRestored));
      } else if (isUnauthorizedError(result.error)) {
        logout();
      } else {
        setOutcome({
          kind: UNKNOWN.includes(result.code) ? "check" : "failed",
          code: result.code,
          databaseCopies: result.databaseCopies,
          accounts: result.accounts,
          accessNotice: result.accessNotice,
        });
      }
    });
  }, [client, logout, state, code, outcome.kind]);

  return outcome;
}
