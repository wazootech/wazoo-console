"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Client } from "@wazootech/client";
import {
  getConnection,
  type CloudflareConnection,
  type CloudflareResult,
} from "@/lib/cloudflare/connection";
import { isUnauthorizedError } from "@/lib/quota-error";
import { useApiQuery } from "@/lib/use-api-query";

/** Each check can also ask the person's own Worker, so it is not more often. */
const POLL_EVERY_MS = 5000;

/**
 * The code that the API sends when the feature exists but can't answer. Any
 * other failure means that connecting is not available, and it stays hidden.
 */
const CANNOT_CHECK = "WORLDS_UNAVAILABLE";

export interface Cloudflare {
  connection: CloudflareConnection | null;
  /** cannotCheck is true when the feature exists but the check failed. */
  cannotCheck: boolean;
  /** checking is true while a check runs, also a repeated one. */
  checking: boolean;
  reload: () => void;
}

/**
 * useCloudflare reads the connection, and again while a setup is running. A
 * 401 does not sign the person out here: this check runs where the feature may
 * not exist, and the other calls of a page notice an ended session.
 */
export function useCloudflare(): Cloudflare {
  const last = useRef<CloudflareConnection | null>(null);
  const check = useCallback(async (client: Client) => {
    const result = await getConnection(client);
    // One failed check must not end the wait for a running setup.
    const keep = last.current?.state === "SETTING_UP" ? last.current : null;
    if (keep && !result.data && !isUnauthorizedError(result.error)) {
      return { data: keep };
    }
    last.current = result.data ?? null;
    return result;
  }, []);
  const { data, loading, reload } =
    useApiQuery<CloudflareResult<CloudflareConnection>>(check);
  const connection = data?.data ?? null;
  const settingUp = connection?.state === "SETTING_UP";

  useEffect(() => {
    if (!settingUp || loading) return;
    const timer = setTimeout(reload, POLL_EVERY_MS);
    return () => clearTimeout(timer);
  }, [settingUp, loading, reload]);

  return {
    connection,
    cannotCheck: data?.code === CANNOT_CHECK,
    checking: loading,
    reload,
  };
}
