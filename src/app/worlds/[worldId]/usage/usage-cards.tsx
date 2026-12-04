import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import type { QuotaSummary } from "@/lib/quota-error";
import { translateMetricName } from "@/lib/translate-metrics";
import type { UsageEvent } from "@wazootech/client";
import { useGT } from "gt-next";

interface UsageCardsProps {
  usage: {
    total: Array<{ metric: string; quantity: number }>;
    events: UsageEvent[];
  };
  quotaSummary: QuotaSummary | null;
}

export function UsageCards({ usage, quotaSummary }: UsageCardsProps) {
  const gt = useGT();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("Metrics")}</CardTitle>
          {usage.total.length > 0 && (
            <CardDescription>
              {gt(
                "Last 30 days (UTC). New activity can take a minute to appear.",
              )}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {usage.total.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {gt(
                "No usage recorded in the last 30 days. Activity from before recording began isn't included.",
              )}
            </p>
          )}
          <div className="divide-y">
            {usage.total.map((m) => (
              <div key={m.metric} className="flex justify-between py-2">
                <span className="text-sm">
                  {translateMetricName(gt, m.metric)}
                </span>
                <span className="text-sm font-mono">
                  {m.quantity.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      {quotaSummary && quotaSummary.limits.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{gt("Limits")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {quotaSummary.limits.map((limit) => (
                <div key={limit.metric} className="flex justify-between py-2">
                  <span className="text-sm">
                    {translateMetricName(gt, limit.metric)}
                  </span>
                  <span className="text-sm font-mono">
                    {limit.quantity.toLocaleString()} /{" "}
                    {limit.limitQuantity.toLocaleString()} ({limit.usagePercent}
                    %)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
