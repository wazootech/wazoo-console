"use client";

import { useMemo, useState } from "react";
import { callWorld, type WorldFailure } from "@/lib/call-world";
import { useAsyncData } from "@/lib/use-async-data";

/** useWorldSetting reads and flips one on/off setting of a world. */
export function useWorldSetting(
  worldId: string,
  token: string | null,
  name: "provenance" | "shacl",
) {
  const [saving, setSaving] = useState(false);
  // Tied to the token it happened with, so picking another one clears it.
  const [saveFailure, setSaveFailure] = useState<{
    token: string;
    failure: WorldFailure;
  } | null>(null);

  const load = useMemo(
    () =>
      token
        ? () =>
            callWorld<Partial<Record<string, boolean>>>(
              worldId,
              token,
              "GET",
              "",
            )
        : null,
    [worldId, token],
  );
  const setting = useAsyncData(load);
  const loaded = token && !setting.loading ? setting.data : undefined;
  const enabled = loaded?.data?.[name];

  async function onToggle() {
    if (!token || enabled === undefined) return;
    setSaving(true);
    setSaveFailure(null);
    const body = { [name]: !enabled };
    const { failure } = await callWorld(worldId, token, "PATCH", "", body);
    setSaving(false);
    if (failure) setSaveFailure({ token, failure });
    else setting.reload();
  }

  return {
    enabled,
    loading: setting.loading,
    saving,
    failure:
      loaded?.failure ??
      (saveFailure?.token === token ? saveFailure?.failure : undefined),
    onToggle,
  };
}
