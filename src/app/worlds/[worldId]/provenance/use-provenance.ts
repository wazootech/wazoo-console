"use client";

import { useMemo, useState } from "react";
import { useAsyncData } from "@/lib/use-async-data";
import {
  cleanIri,
  fetchProvenance,
  fetchProvenanceSetting,
  saveProvenanceSetting,
  type ProvenanceFailure,
} from "./provenance-api";

export function useProvenance(worldId: string, initialSubject: string) {
  const [token, setToken] = useState<string | null>(null);
  const [subject, setSubject] = useState(initialSubject);
  const [predicate, setPredicate] = useState("");
  const [lookup, setLookup] = useState(
    initialSubject
      ? { subject: cleanIri(initialSubject), predicate: "" }
      : null,
  );
  const [saving, setSaving] = useState(false);
  // Tied to the token it happened with, so picking another one clears it.
  const [saveFailure, setSaveFailure] = useState<{
    token: string;
    failure: ProvenanceFailure;
  } | null>(null);

  const loadSetting = useMemo(
    () => (token ? () => fetchProvenanceSetting(worldId, token) : null),
    [worldId, token],
  );
  const setting = useAsyncData(loadSetting);
  const loaded = token && !setting.loading ? setting.data : undefined;
  const enabled = loaded?.data?.provenance;

  const loadRecords = useMemo(
    () =>
      token && enabled && lookup
        ? () => fetchProvenance(worldId, token, lookup)
        : null,
    [worldId, token, enabled, lookup],
  );
  const records = useAsyncData(loadRecords);
  const found = loadRecords && !records.loading ? records.data : undefined;

  async function toggle() {
    if (!token || enabled === undefined) return;
    setSaving(true);
    setSaveFailure(null);
    const { failure } = await saveProvenanceSetting(worldId, token, !enabled);
    setSaving(false);
    if (failure) setSaveFailure({ token, failure });
    else setting.reload();
  }

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const iri = cleanIri(subject);
    if (iri) setLookup({ subject: iri, predicate: cleanIri(predicate) });
  }

  return {
    setToken,
    enabled,
    settingLoading: setting.loading,
    settingFailure:
      loaded?.failure ??
      (saveFailure?.token === token ? saveFailure?.failure : undefined),
    saving,
    toggle,
    subject,
    setSubject,
    predicate,
    setPredicate,
    handleLookup,
    recordsLoading: records.loading,
    recordsFailure: found?.failure,
    records: found?.data?.records,
  };
}
