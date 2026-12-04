import { Loader2 } from "lucide-react";
import { ErrorCard } from "@/components/error-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { WorldTokenErrorCard } from "@/components/world-token-error-card";
import type { WorldFailure } from "@/lib/call-world";
import { useGT } from "gt-next";

interface WorldSettingCardProps {
  worldId: string;
  title: string;
  description: string;
  enabled: boolean | undefined;
  loading: boolean;
  saving: boolean;
  failure: WorldFailure | undefined;
  onToggle: () => void;
}

/** An on/off setting of a world: what it does now, and a button to change it. */
export function WorldSettingCard(p: WorldSettingCardProps) {
  const gt = useGT();
  return (
    <div className="space-y-4">
      <Card className="border border-zinc-800 bg-zinc-950 text-white">
        <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">{p.title}</h2>
              {p.enabled !== undefined && (
                <Badge variant={p.enabled ? "default" : "secondary"}>
                  {p.enabled ? gt("On") : gt("Off")}
                </Badge>
              )}
            </div>
            <p className="text-xs text-zinc-400 max-w-2xl">{p.description}</p>
          </div>
          <Button
            variant={p.enabled ? "outline" : "default"}
            onClick={p.onToggle}
            disabled={p.enabled === undefined || p.saving}
            className="shrink-0"
          >
            {(p.loading || p.saving) && <Loader2 className="animate-spin" />}
            {p.enabled ? gt("Turn off") : gt("Turn on")}
          </Button>
        </CardContent>
      </Card>
      {p.failure &&
        (p.failure.invalidToken ? (
          <WorldTokenErrorCard worldId={p.worldId} />
        ) : (
          <ErrorCard message={p.failure.error} />
        ))}
    </div>
  );
}
