"use client";

import { useMemo, useState } from "react";
import { useAsyncData } from "@/lib/use-async-data";
import { useWorldSetting } from "@/lib/use-world-setting";
import { cleanIri, fetchProvenance } from "./provenance-api";

export function useProvenance(worldId: string, initialSubject: string) {
  const [token, setToken] = useState<string | null>(null);
  const [subject, setSubject] = useState(initialSubject);
  const [predicate, setPredicate] = useState("");
  const [lookup, setLookup] = useState(
    initialSubject
      ? { subject: cleanIri(initialSubject), predicate: "" }
      : null,
  );
  const setting = useWorldSetting(worldId, token, "provenance");
  const { enabled } = setting;

  const loadRecords = useMemo(
    () =>
      token && enabled && lookup
        ? () => fetchProvenance(worldId, token, lookup)
        : null,
    [worldId, token, enabled, lookup],
  );
  const records = useAsyncData(loadRecords);
  const found = loadRecords && !records.loading ? records.data : undefined;

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const iri = cleanIri(subject);
    if (iri) setLookup({ subject: iri, predicate: cleanIri(predicate) });
  }

  return {
    setToken,
    setting,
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
