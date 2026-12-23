"use client";

import { useGT } from "gt-next";
import { PageHeader } from "@/components/page-header";
import { CheckConnection } from "./check-connection";
import { OutcomeView } from "./outcome-view";
import { useFinish, type CallbackParams } from "./use-finish";

/** FinishConnection is the page after Cloudflare's sign-in page. */
export function FinishConnection(params: CallbackParams) {
  const gt = useGT();
  const outcome = useFinish(params);
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title={gt("Connect Cloudflare")} />
      {outcome.kind === "check" ? (
        <CheckConnection unknown={outcome} />
      ) : (
        <OutcomeView outcome={outcome} />
      )}
    </div>
  );
}
