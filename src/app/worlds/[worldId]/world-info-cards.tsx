import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { WorldIdentity } from "@/lib/world-identity";
import { useGT } from "gt-next";

const stateVariant: Record<string, "default" | "secondary" | "destructive"> = {
  ACTIVE: "default",
  SUSPENDED: "secondary",
  DELETED: "destructive",
};

export function WorldInfoCards({ world }: { world: WorldIdentity }) {
  const gt = useGT();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("State")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Badge variant={stateVariant[world.state] ?? "secondary"}>
            {world.state}
          </Badge>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("Region")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{world.region}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("Backend")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">{world.backend}</p>
        </CardContent>
      </Card>
      {world.storageLocation ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{gt("Stored in")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              {world.storageLocation === "CLOUDFLARE"
                ? gt("Your Cloudflare account")
                : "Wazoo"}
            </p>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("Created")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            {world.createTime
              ? new Date(world.createTime).toLocaleString()
              : "—"}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{gt("Updated")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            {world.updateTime
              ? new Date(world.updateTime).toLocaleString()
              : "—"}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
