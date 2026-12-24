"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { ConnectDialog } from "./connect-dialog";
import { DisconnectButton } from "./disconnect-button";
import { ProblemNotice } from "./problem-notice";
import { StartEmptyButton } from "./start-empty-button";
import { canDisconnect, hasCopy, signInLabel } from "./state-text";
import { canRecheck, useRecheck } from "./use-recheck";

/** After "Check again", the texts of these advise a sign-in. */
const SIGN_IN_AFTER_CHECK = [
  "CLOUDFLARE_SIGN_IN_NEEDED",
  "CLOUDFLARE_WORKER_REFUSED",
  "CLOUDFLARE_WORKER_OUTDATED",
  "CLOUDFLARE_WORKER_UNREACHABLE",
  "CLOUDFLARE_DATABASE_UNREACHABLE",
];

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

  const needsSignIn = !!problem && SIGN_IN_AFTER_CHECK.includes(problem.code);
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
        {canDisconnect(connection) ? (
          <DisconnectButton connection={connection} reload={reload} />
        ) : null}
        {state === "DATABASE_LOST" && !hasCopy(connection) ? (
          <StartEmptyButton connection={connection} reload={reload} />
        ) : null}
      </div>
      <ConnectDialog
        open={connecting}
        onOpenChange={setConnecting}
        replaceKey={[problem, connection.problem].some(
          (found) => found?.code === "CLOUDFLARE_WORKER_REFUSED",
        )}
      />
    </div>
  );
}
