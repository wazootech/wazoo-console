"use client";

import { useId, useState } from "react";
import { useGT, useLocale } from "gt-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  EmbeddingCredential,
  EmbeddingProvider,
} from "@/lib/embedding-keys";
import { KeyForm } from "./key-form";
import { keyLabel, keyText } from "./key-text";
import { RemoveKeyButton } from "./remove-key-button";

/** ProviderKey shows the key of one provider, and what can be done with it. */
export function ProviderKey({
  provider,
  credential,
  checking,
  onChanged,
}: {
  provider: EmbeddingProvider;
  credential: EmbeddingCredential | undefined;
  checking: boolean;
  /** onChanged gets what to tell the person, or null after "Cancel". */
  onChanged: (notice: string | null) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  const { name } = provider;
  const stored = !!credential && credential.status !== "revoked";

  function close(notice: string | null) {
    setEditing(false);
    onChanged(notice);
  }

  return (
    <section aria-labelledby={titleId} className="space-y-3 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <h4 id={titleId} className="text-sm font-medium">
          {name}
        </h4>
        <Badge
          variant={credential?.status === "active" ? "default" : "outline"}
        >
          {checking ? gt("Checking...") : keyLabel(gt, credential)}
        </Badge>
      </div>
      {checking ? null : (
        <p className="text-sm text-muted-foreground">
          {keyText(gt, name, locale, credential)}
        </p>
      )}
      {editing ? (
        <KeyForm
          provider={provider}
          onCancel={() => close(null)}
          onSaved={() =>
            close(
              gt(
                "Your {provider} key is saved. Wazoo has not tested it. If {provider} keeps refusing it, you will see that here.",
                { provider: name },
              ),
            )
          }
        />
      ) : checking ? null : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={stored ? "outline" : "default"}
            aria-describedby={titleId}
            onClick={() => setEditing(true)}
          >
            {stored ? gt("Replace key") : gt("Add key")}
          </Button>
          {stored ? (
            <RemoveKeyButton
              provider={provider}
              onRemoved={() =>
                close(
                  gt(
                    "Your {provider} key is removed. For up to a minute, searches can still use it.",
                    { provider: name },
                  ),
                )
              }
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
