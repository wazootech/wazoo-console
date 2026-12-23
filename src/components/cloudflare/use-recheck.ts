"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  recheckCloudflare,
  type CloudflareConnection,
  type CloudflareProblem,
} from "@/lib/cloudflare/connection";
import { isUnauthorizedError } from "@/lib/quota-error";

/**
 * canRecheck is true when the person can repair something in Cloudflare, or
 * only wait. Reading the connection again would not notice that.
 */
export function canRecheck(connection: CloudflareConnection): boolean {
  return (
    connection.state === "DATABASE_CHANGED" ||
    connection.problem?.code === "CLOUDFLARE_WORKER_UNREACHABLE" ||
    !!connection.oldWorkers?.length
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
