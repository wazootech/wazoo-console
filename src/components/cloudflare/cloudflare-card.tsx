"use client";

import { Loader2 } from "lucide-react";
import { useGT } from "gt-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConnectionActions } from "./connection-actions";
import { ConnectionDetails } from "./connection-details";
import { ConnectionNotices } from "./connection-notices";
import { ProblemNotice } from "./problem-notice";
import { faultOf, stateLabel, stateText } from "./state-text";
import { useCloudflare } from "./use-cloudflare";

/** The text of the state already says what these problems are. */
const EXPLAINED = ["CLOUDFLARE_DATABASE_LOST", "CLOUDFLARE_DATABASE_CHANGED"];

/**
 * CloudflareCard shows the person's own Cloudflare account and what they can do
 * with it. It is empty where connecting is not available.
 */
export function CloudflareCard() {
  const gt = useGT();
  const { connection, cannotCheck, checking, reload } = useCloudflare();
  const fault = connection && faultOf(connection);
  if (!connection && !cannotCheck) return null;

  return (
    <Card id="cloudflare" aria-labelledby="cloudflare-card-title">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle id="cloudflare-card-title" className="text-sm">
            Cloudflare
          </CardTitle>
          {connection ? (
            <Badge
              variant={connection.state === "CONNECTED" ? "default" : "outline"}
            >
              {stateLabel(gt, connection)}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {connection ? (
          <>
            <p
              role="status"
              className="flex items-start gap-2 text-sm text-muted-foreground"
            >
              {connection.state === "SETTING_UP" ? (
                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
              ) : null}
              {stateText(gt, connection)}
            </p>
            {fault && !EXPLAINED.includes(fault.code) ? (
              <ProblemNotice problem={fault} />
            ) : null}
            <ConnectionNotices connection={connection} />
            {connection.state === "NOT_CONNECTED" ? null : (
              <ConnectionDetails connection={connection} />
            )}
            <ConnectionActions
              connection={connection}
              checking={checking}
              reload={reload}
            />
          </>
        ) : (
          <>
            <ProblemNotice problem={{ code: "WORLDS_UNAVAILABLE" }} />
            <Button variant="outline" onClick={reload} disabled={checking}>
              {gt("Check again")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
