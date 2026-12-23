"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  startCloudflareSignIn,
  type CloudflareProblem,
} from "@/lib/cloudflare/connection";
import { isUnauthorizedError } from "@/lib/quota-error";

/** useCloudflareSignIn takes the person to Cloudflare's page. */
export function useCloudflareSignIn() {
  const { client, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  /** The error that kept the person here. */
  const [problem, setProblem] = useState<CloudflareProblem | null>(null);

  async function leave(options: { accountId?: string; replaceKey?: boolean }) {
    if (!client || leaving) return;
    setLeaving(true);
    setProblem(null);
    const result = await startCloudflareSignIn(client, options);
    if (result.code === undefined) {
      // `leaving` stays true until the browser has left.
      window.location.assign(result.data);
      return;
    }
    if (isUnauthorizedError(result.error)) {
      logout();
      return;
    }
    setProblem(result);
    setLeaving(false);
  }

  return { leave, leaving, problem };
}
