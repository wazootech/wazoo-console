"use client";

import { Loader2 } from "lucide-react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import { signInHelps } from "@/lib/cloudflare/sign-in-helps";
import { AccessNotice } from "./access-notice";
import { AccountChoice } from "./account-choice";
import { ProblemNotice } from "./problem-notice";
import { SettingsLink } from "./settings-link";
import { useCloudflareSignIn } from "./use-cloudflare-sign-in";
import type { Outcome } from "./use-finish";

export type KnownOutcome = Exclude<Outcome, { kind: "check" }>;

/** OutcomeView shows an outcome and what the person can do next. */
export function OutcomeView({ outcome }: { outcome: KnownOutcome }) {
  const gt = useGT();
  switch (outcome.kind) {
    case "finishing":
      return (
        <p role="status" className="flex items-start gap-2 text-sm">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
          {gt(
            "Setting up your Cloudflare account. This can take over a minute. Keep this page open. If it closes, open Settings to see how far the setup is.",
          )}
        </p>
      );
    case "connected":
      return (
        <div className="space-y-4">
          <p role="status" className="text-sm">
            {gt(
              "Your Cloudflare account is connected. Your new worlds are stored there.",
            )}
          </p>
          {outcome.problem ? <ProblemNotice problem={outcome.problem} /> : null}
          {outcome.databaseRestored ? (
            <p className="text-sm">
              {gt(
                "Wazoo found your old database again and uses it, with its worlds.",
              )}
            </p>
          ) : null}
          {outcome.accessNotice ? <AccessNotice /> : null}
          <SettingsLink />
        </div>
      );
    case "unsure":
      return (
        <div className="space-y-4">
          <p role="status" className="text-sm">
            {gt(
              "Your Wazoo account has a working Cloudflare connection, but Wazoo can't tell whether this sign-in changed it. Look in Settings to see which Cloudflare account is connected.",
            )}
          </p>
          {outcome.accessNotice ? <AccessNotice /> : null}
          <SettingsLink />
        </div>
      );
    case "declined":
      return (
        <div className="space-y-4">
          <p role="alert" className="text-sm">
            {gt(
              "You did not give Wazoo access. Nothing was changed in Cloudflare.",
            )}
          </p>
          <TryAgain />
        </div>
      );
    case "failed":
      if (outcome.accounts?.length) {
        return (
          <AccountChoice
            accounts={outcome.accounts}
            accessNotice={outcome.accessNotice}
          />
        );
      }
      return (
        <div className="space-y-4">
          <ProblemNotice problem={outcome} />
          {signInHelps(outcome.code) ? (
            <TryAgain
              replaceKey={outcome.code === "CLOUDFLARE_WORKER_REFUSED"}
            />
          ) : (
            <SettingsLink />
          )}
        </div>
      );
  }
}

function TryAgain({ replaceKey }: { replaceKey?: boolean }) {
  const gt = useGT();
  const { leave, leaving, problem } = useCloudflareSignIn();
  return (
    <>
      {problem ? <ProblemNotice problem={problem} /> : null}
      <div className="flex items-center gap-4">
        <Button onClick={() => leave({ replaceKey })} disabled={leaving}>
          {gt("Sign in to Cloudflare again")}
        </Button>
        <SettingsLink />
      </div>
    </>
  );
}
