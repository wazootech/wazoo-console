"use client";

import { useCallback, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useApiQuery } from "@/lib/use-api-query";
import { AppShell } from "@/components/app-shell";
import { ErrorCard } from "@/components/error-card";
import { PageHeader } from "@/components/page-header";
import { TokenSecretCard } from "@/components/token-secret-card";
import { TokenListItem } from "@/components/token-list-item";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Plus } from "lucide-react";
import {
  listPlatformTokens,
  deletePlatformToken,
  type Client,
  type PlatformToken,
} from "@wazootech/client";
import { CreateTokenDialog } from "./create-token-dialog";
import { errMsg } from "./err-msg";
import { useGT } from "gt-next";

export default function TokensPage() {
  const gt = useGT();
  const { client } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newSecret, setNewSecret] = useState<{
    uid: string;
    name: string;
    token: string;
  } | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  const listTokens = useCallback(
    (c: Client) => listPlatformTokens({ client: c }),
    [],
  );
  const { data: result, loading, reload } = useApiQuery(listTokens);
  const tokens: PlatformToken[] = result?.data?.tokens ?? [];
  const error = actionError ?? (result?.error ? errMsg(result.error) : null);

  async function handleRevoke(tokenName: string) {
    if (!client) return;
    const res = await deletePlatformToken({ client, path: { tokenName } });
    if (res.error) {
      setActionError(errMsg(res.error));
      return;
    }
    setActionError(null);
    reload();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={gt("API Tokens", {
            $context: "Page title: Wazoo platform API access tokens",
          })}
          description={gt("Manage platform API tokens for authentication")}
          actions={
            <Button onClick={() => setShowCreate(true)}>
              <Plus className="size-4" /> {gt("Create Token")}
            </Button>
          }
        />
        {newSecret && (
          <TokenSecretCard
            token={newSecret.token}
            showSecret={showSecret}
            maskedLength={60}
            onToggle={() => setShowSecret(!showSecret)}
            onDismiss={() => setNewSecret(null)}
          />
        )}
        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        )}
        {error && <ErrorCard message={error} />}
        {!loading && tokens.length > 0 && (
          <div className="space-y-2">
            {tokens.map((t) => (
              <TokenListItem
                key={t.uid}
                name={t.name}
                uid={t.uid}
                typeBadge={gt("Platform Token")}
                scopes={
                  t.scope ? t.scope.split(/\s+/).filter(Boolean) : undefined
                }
                onRevoke={() => handleRevoke(t.name)}
              />
            ))}
          </div>
        )}
        {!loading && tokens.length === 0 && !error && (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              {gt("No API tokens yet.")}
            </CardContent>
          </Card>
        )}
        <CreateTokenDialog
          open={showCreate}
          onOpenChange={setShowCreate}
          onCreated={(uid, name, token) => {
            setShowSecret(false); // The last one may have been revealed.
            setNewSecret({ uid, name, token });
            reload();
          }}
        />
      </div>
    </AppShell>
  );
}
