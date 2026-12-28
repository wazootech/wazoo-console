import { Loader2, Sparkles } from "lucide-react";
import type { UserPlan } from "@wazootech/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGT } from "gt-next";

/**
 * A stored triple costs about 15 database rows: 13 for the table and its 12
 * indexes, and 2 for its provenance, which new worlds record.
 */
const ROWS_PER_TRIPLE = 15;
/** With a text value it costs about 5 more, for search. Long text costs more. */
const ROWS_PER_TEXT_TRIPLE = 20;

interface PlanDetailsProps {
  plan: UserPlan;
  error: string | null;
  busy: "checkout" | "portal" | null;
  goTo: (kind: "checkout" | "portal") => void;
}

export function PlanDetails({ plan, busy, goTo }: PlanDetailsProps) {
  const gt = useGT();
  const limit = plan.dailyRowWrites ?? null;
  const used = plan.rowsWrittenToday ?? null;
  const percent =
    limit && used !== null
      ? Math.min(100, Math.floor((used / limit) * 100))
      : 0;
  const isPro = plan.plan === "pro";

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {gt("Current plan")}
        </span>
        <Badge variant={isPro ? "default" : "secondary"}>
          {isPro ? gt("Pro") : gt("Free")}
        </Badge>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">
            {gt("Daily write usage")}
          </span>
          <span>
            {limit !== null && used !== null
              ? gt("{used} of {limit} rows", {
                  used: used.toLocaleString(),
                  limit: limit.toLocaleString(),
                })
              : gt("Unavailable right now")}
          </span>
        </div>
        {limit !== null && used !== null && (
          <>
            <div
              role="progressbar"
              aria-label={gt("Daily write usage")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 w-full overflow-hidden rounded bg-zinc-800"
            >
              <div
                className={`h-full ${percent >= 90 ? "bg-red-500" : "bg-primary"}`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {gt(
                "Each stored triple uses about {rows} rows, or {textRows} if its value is text. Long text and inference use more. So this plan holds about {triples} new triples a day, or {textTriples} with text. This limit does not apply to reading. The count resets at 00:00 UTC.",
                {
                  rows: ROWS_PER_TRIPLE,
                  textRows: ROWS_PER_TEXT_TRIPLE,
                  triples: Math.floor(limit / ROWS_PER_TRIPLE).toLocaleString(),
                  textTriples: Math.floor(
                    limit / ROWS_PER_TEXT_TRIPLE,
                  ).toLocaleString(),
                  $context: "Plan usage explanation for the daily write limit",
                },
              )}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {plan.billing.checkoutAvailable && (
          <Button onClick={() => goTo("checkout")} disabled={busy !== null}>
            {busy === "checkout" ? (
              <Loader2 className="size-4 animate-spin mr-1.5" />
            ) : (
              <Sparkles className="size-4 mr-1.5" />
            )}
            {gt("Upgrade to Pro")}
          </Button>
        )}
        {plan.billing.portalAvailable && (
          <Button
            variant="outline"
            onClick={() => goTo("portal")}
            disabled={busy !== null}
          >
            {busy === "portal" && (
              <Loader2 className="size-4 animate-spin mr-1.5" />
            )}
            {gt("Manage billing")}
          </Button>
        )}
      </div>
      {!plan.billing.checkoutAvailable &&
        !plan.billing.portalAvailable &&
        !isPro && (
          <p className="text-xs text-muted-foreground">
            {gt(
              "Paid plans are not available yet. Free is included while Wazoo is in alpha.",
            )}
          </p>
        )}
    </>
  );
}
