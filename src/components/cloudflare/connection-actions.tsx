"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { ConnectDialog } from "./connect-dialog";
import { DisconnectButton } from "./disconnect-button";
import { ProblemNotice } from "./problem-notice";
import { StartEmptyButton } from "./start-empty-button";
import { signInLabel } from "./state-text";
import { canRecheck, useRecheck } from "./use-recheck";

/** ConnectionActions holds the buttons for what the person can do next. */
export function ConnectionActions({
  connection,
  checking,
  reload,
}: {
  connection: CloudflareConnection;
  checking: boolean;
  reload: () => void;
}) {
  const gt = useGT();
  const [connecting, setConnecting] = useState(false);
  const { recheck, working, problem } = useRecheck(reload);
  const { state } = connection;
  if (state === "SETTING_UP") return null;

  const needsSignIn = problem?.code === "CLOUDFLARE_SIGN_IN_NEEDED";
  const label = signInLabel(gt, connection, needsSignIn);
  const repairable = canRecheck(connection);

  return (
    <div className="space-y-4">
      {state === "CONNECTED" ? (
        <p className="text-sm text-muted-foreground">
          {gt("Search by meaning also needs your own embedding key.")}{" "}
          <a
            href="https://docs.wazoo.dev/guides/byok-embeddings"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline underline-offset-4"
          >
            {gt("How to add an embedding key (new tab)")}
          </a>
        </p>
      ) : null}
      {problem ? <ProblemNotice problem={problem} /> : null}
      <div className="flex flex-wrap gap-2">
        {label ? (
          <Button onClick={() => setConnecting(true)}>{label}</Button>
        ) : null}
        {repairable || state === "UNREACHABLE" ? (
          <Button
            variant="outline"
            onClick={repairable ? recheck : reload}
            disabled={working || checking}
          >
            {gt("Check again")}
          </Button>
        ) : null}
        {state === "DATABASE_LOST" ? (
          <StartEmptyButton connection={connection} reload={reload} />
        ) : null}
        {state !== "NOT_CONNECTED" && state !== "DISCONNECTED" ? (
          <DisconnectButton connection={connection} reload={reload} />
        ) : null}
      </div>
      <ConnectDialog
        open={connecting}
        onOpenChange={setConnecting}
        replaceKey={connection.problem?.code === "CLOUDFLARE_WORKER_REFUSED"}
      />
    </div>
  );
}
