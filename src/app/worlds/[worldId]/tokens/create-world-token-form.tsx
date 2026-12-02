import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGT } from "gt-next";

/** Names a new world token. Provenance shows the name beside each change. */
export function CreateWorldTokenForm({
  onCreate,
}: {
  onCreate: (name: string) => Promise<boolean>;
}) {
  const gt = useGT();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const created = await onCreate(name.trim());
    setCreating(false);
    if (created) setName("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col sm:flex-row sm:items-end gap-4"
    >
      <div className="space-y-1.5 flex-1">
        <Label htmlFor="world-token-name" className="text-zinc-400 text-xs">
          {gt("Token name (shown beside its changes in Provenance)")}
        </Label>
        <Input
          id="world-token-name"
          placeholder={gt("Support agent")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={creating}>
        <Plus className="size-4" /> {gt("Create Token")}
      </Button>
    </form>
  );
}
