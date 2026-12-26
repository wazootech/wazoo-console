"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import {
  INVALID_KEY,
  saveEmbeddingKey,
  type EmbeddingProvider,
} from "@/lib/embedding-keys";
import { isUnauthorizedError } from "@/lib/quota-error";
import { focusIsFree } from "./focus-is-free";
import { KeyProblem } from "./key-problem";

/**
 * KeyForm takes a new key. The key is only ever in the field, not in React's
 * state, and the field has no name, so that no browser puts it in an address.
 */
export function KeyForm({
  provider,
  onSaved,
  onCancel,
}: {
  provider: EmbeddingProvider;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const gt = useGT();
  const id = useId();
  const { client, logout } = useAuth();
  const field = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const input = field.current;
    if (!client || !input || saving) return;
    setSaving(true);
    setCode(null);
    const result = await saveEmbeddingKey(
      client,
      provider.id,
      input.value.trim(),
    );
    setSaving(false);
    if (isUnauthorizedError(result.error)) {
      input.value = "";
      logout();
    } else if (result.code === undefined) {
      input.value = "";
      onSaved();
    } else {
      setCode(result.code);
      if (focusIsFree(input.form)) input.focus();
    }
  }

  return (
    <form method="post" onSubmit={save} className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={id}>
          {gt("{provider} key", { provider: provider.name })}
        </Label>
        <Input
          ref={field}
          id={id}
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          required
          readOnly={saving}
          aria-invalid={code === INVALID_KEY}
          aria-describedby={`${id}-hint`}
        />
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {gt("After you save the key, nobody can see it here again.")}
        </p>
      </div>
      {code === null ? null : (
        <KeyProblem
          code={code}
          text={
            code === INVALID_KEY
              ? gt(
                  "This is not a complete key. A key has 16 to 512 characters and no spaces.",
                )
              : code === "EMBEDDINGS_NOT_CONFIGURED"
                ? gt("Wazoo can't save embedding keys now. Try again later.")
                : gt(
                    "Wazoo could not confirm that the key was saved. Try again in a minute.",
                  )
          }
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          {gt("Save key")}
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          {gt("Cancel")}
        </Button>
      </div>
    </form>
  );
}
