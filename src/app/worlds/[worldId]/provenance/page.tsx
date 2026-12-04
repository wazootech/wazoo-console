"use client";

import { use } from "react";
import { AppShell } from "@/components/app-shell";
import { ErrorCard } from "@/components/error-card";
import { NavTabs } from "@/components/nav-tabs";
import { PageHeader } from "@/components/page-header";
import { WorldSettingCard } from "@/components/world-setting-card";
import { WorldTokenSelector } from "@/components/world-token-selector";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getWorldTabs, translateWorldTabLabel } from "@/lib/utils";
import { ProvenanceLookupForm } from "./provenance-lookup-form";
import { ProvenanceTable } from "./provenance-table";
import { useProvenance } from "./use-provenance";
import { useGT } from "gt-next";

export default function ProvenancePage({
  params,
  searchParams,
}: {
  params: Promise<{ worldId: string }>;
  searchParams: Promise<{ subject?: string | string[] }>;
}) {
  const { worldId } = use(params);
  const { subject } = use(searchParams);
  const gt = useGT();
  const tabs = getWorldTabs(worldId).map((t) => ({
    ...t,
    label: translateWorldTabLabel(gt, t.label),
  }));
  const p = useProvenance(worldId, typeof subject === "string" ? subject : "");

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={gt("Provenance", {
            $context: "Page title: where each fact in the world came from",
          })}
          description={gt(
            "See who wrote each fact, when, and where it came from",
          )}
        />
        <NavTabs tabs={tabs} />

        <WorldTokenSelector worldId={worldId} onTokenChange={p.setToken} />

        <WorldSettingCard
          {...p.setting}
          worldId={worldId}
          title={gt("Recording")}
          description={
            p.setting.enabled
              ? gt(
                  "Each change saves who made it, when, and its source. If you turn this off, existing records are kept, but you can't read them until it's on again.",
                )
              : gt(
                  "Turn this on to save who makes each change, when, and its source. Changes made while it's off are never recorded. Recording adds to the database rows each write uses.",
                )
          }
        />

        {p.setting.enabled && (
          <Card className="border border-zinc-800 bg-zinc-950 text-white">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">
                {gt("Look up a subject")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProvenanceLookupForm
                subject={p.subject}
                setSubject={p.setSubject}
                predicate={p.predicate}
                setPredicate={p.setPredicate}
                loading={p.recordsLoading}
                onSubmit={p.handleLookup}
              />
              {p.recordsFailure && (
                <ErrorCard message={p.recordsFailure.error} />
              )}
              {p.records?.length === 0 && (
                <p className="py-8 text-center text-zinc-400 text-xs">
                  {gt("This world has no facts that match.")}
                </p>
              )}
              {p.records && p.records.length > 0 && (
                <ProvenanceTable records={p.records} />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
