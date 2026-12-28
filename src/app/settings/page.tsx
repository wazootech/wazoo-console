"use client";

import { AppShell } from "@/components/app-shell";
import { CloudflareCard } from "@/components/cloudflare/cloudflare-card";
import { EmbeddingKeysCard } from "@/components/embedding-keys/embedding-keys-card";
import { PlanCard } from "@/components/plan-card";
import { PageHeader } from "@/components/page-header";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LogOut, CheckCircle, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { getHealth } from "@wazootech/client";
import { useAccountData } from "./use-account-data";
import { DeleteAccountDialogs } from "./delete-account-dialogs";
import { YourDataCard } from "./your-data-card";
import { useGT } from "gt-next";

export default function SettingsPage() {
  const gt = useGT();
  const acct = useAccountData();
  const { user, client, logout } = acct;
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (!client) return;
    getHealth({ client }).then((r) => setApiOk(!r.error));
  }, [client]);

  return (
    <AppShell>
      <div className="space-y-6 max-w-2xl">
        <PageHeader
          title={gt("Settings")}
          description={gt("Account, plan and API status")}
        />
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{gt("Account")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">
                {gt("Email")}
              </span>
              <span className="text-sm">{user?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">
                {gt("User ID")}
              </span>
              <span className="text-sm font-mono">{user?.uid}</span>
            </div>
          </CardContent>
        </Card>
        <PlanCard />
        <CloudflareCard />
        <EmbeddingKeysCard />
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{gt("API Status")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              {apiOk === null ? (
                <Badge variant="secondary">{gt("Checking...")}</Badge>
              ) : apiOk ? (
                <Badge className="gap-1">
                  <CheckCircle className="size-3" />
                  {gt("Connected")}
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="size-3" />
                  {gt("Error")}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                api.wazoo.dev
              </span>
            </div>
          </CardContent>
        </Card>
        <YourDataCard
          hasClient={!!client}
          exporting={acct.exporting}
          exportError={acct.exportError}
          onExport={acct.handleExport}
          onDelete={() => {
            acct.setDeleteError(null);
            acct.setDeleteOpen(true);
          }}
        />
        <Button variant="outline" onClick={() => logout()}>
          <LogOut className="size-4" />
          {gt("Sign out")}
        </Button>
      </div>

      <DeleteAccountDialogs {...acct} />
    </AppShell>
  );
}
