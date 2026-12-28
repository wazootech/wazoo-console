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
  unknown,
  onChanged,
  onCancelled,
}: {
  provider: EmbeddingProvider;
  credential: EmbeddingCredential | undefined;
  checking: boolean;
  /** unknown is true when the check failed. Only an open form stays then. */
  unknown: boolean;
  /** onChanged gets what to tell the person, or null for nothing. */
  onChanged: (notice: string | null) => void;
  onCancelled: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const titleId = useId();
  const [form, setForm] = useState<"add" | "replace" | null>(null);
  const { name } = provider;
  const stored = !!credential && credential.status !== "revoked";

  if (unknown && !form) return null;

  function saved() {
    setForm(null);
    onChanged(
      form === "replace"
        ? gt(
            "Your {provider} key is replaced. Wazoo has not tested the new one. If {provider} keeps refusing it, you will see that here. For up to a minute, searches can still use the old key, so wait a minute before you revoke it at {provider}.",
            { provider: name },
          )
        : gt(
            "Your {provider} key is saved. Wazoo has not tested it. If {provider} keeps refusing it, you will see that here.",
            { provider: name },
          ),
    );
  }

  return (
    <section aria-labelledby={titleId} className="space-y-3 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <h4 id={titleId} className="text-sm font-medium">
          {name}
        </h4>
        {unknown ? null : (
          <Badge
            variant={credential?.status === "active" ? "default" : "outline"}
          >
            {checking ? gt("Checking...") : keyLabel(gt, credential)}
          </Badge>
        )}
      </div>
      {checking || unknown ? null : (
        <p className="text-sm text-muted-foreground">
          {keyText(gt, name, locale, credential)}
        </p>
      )}
      {form ? (
        <KeyForm
          provider={provider}
          onCancel={() => {
            setForm(null);
            onCancelled();
          }}
          onSaved={saved}
        />
      ) : checking ? null : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={stored ? "outline" : "default"}
            aria-describedby={titleId}
            onClick={() => setForm(stored ? "replace" : "add")}
          >
            {stored ? gt("Replace key") : gt("Add key")}
          </Button>
          {stored ? (
            <RemoveKeyButton
              provider={provider}
              onRemoved={(removed) =>
                onChanged(
                  removed
                    ? gt(
                        "Your {provider} key is removed. For up to a minute, searches can still use it.",
                        { provider: name },
                      )
                    : null,
                )
              }
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
