import { WorldSettingCard } from "@/components/world-setting-card";
import { useWorldSetting } from "@/lib/use-world-setting";
import { useGT } from "gt-next";

export function ShaclSetting({
  worldId,
  token,
}: {
  worldId: string;
  token: string | null;
}) {
  const gt = useGT();
  const setting = useWorldSetting(worldId, token, "shacl");
  return (
    <WorldSettingCard
      {...setting}
      worldId={worldId}
      title={gt("SHACL checks")}
      description={
        setting.enabled === false
          ? gt(
              "Changes are saved without being checked. Turning this on doesn't check facts that are already stored.",
            )
          : gt(
              "Changes that break the world's SHACL shapes are refused. A world without shapes accepts everything. The SPARQL page has a sample shape to start from.",
            )
      }
    />
  );
}
