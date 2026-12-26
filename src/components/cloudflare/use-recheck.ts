"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  recheckCloudflare,
  type CloudflareConnection,
  type CloudflareProblem,
} from "@/lib/cloudflare/connection";
import { signInHelps } from "@/lib/cloudflare/sign-in-helps";
import { isUnauthorizedError } from "@/lib/quota-error";
import { faultOf } from "./state-text";

/**
 * canRecheck is true when the person can repair something in Cloudflare, or
 * only wait. Reading the connection again would not notice that.
 */
export function canRecheck(connection: CloudflareConnection): boolean {
  const { state } = connection;
  const code = faultOf(connection)?.code;
  return (
    state === "DATABASE_CHANGED" ||
    state === "DATABASE_LOST" ||
    code === "CLOUDFLARE_WORKER_UNREACHABLE" ||
    code === "CLOUDFLARE_WORKER_UPDATING" ||
    code === "CLOUDFLARE_DATABASE_UNREACHABLE" ||
    code === "CLOUDFLARE_DATABASE_MISMATCH" ||
    // After a limit, this finishes the setup or update without a sign-in.
    (code !== undefined &&
      !signInHelps(code) &&
      (state === "CONNECTED" || state === "SETUP_FAILED"))
  );
}

/** useRecheck makes the API look at the person's Cloudflare again. */
export function useRecheck(reload: () => void) {
  const { client, logout } = useAuth();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<CloudflareProblem | null>(null);

  async function recheck() {
    if (!client || working) return;
    setWorking(true);
    setProblem(null);
    const result = await recheckCloudflare(client);
    setWorking(false);
    if (isUnauthorizedError(result.error)) {
      logout();
      return;
    }
    if (!result.data) setProblem(result);
    reload();
  }

  return { recheck, working, problem };
}
