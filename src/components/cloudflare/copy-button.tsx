"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";

/** CopyButton copies `text`. `label` says what that is. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const gt = useGT();
  const [copied, setCopied] = useState(false);

  async function copy() {
    // Without the permission, the text can still be selected.
    const done = await navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
    setCopied(done);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-6 shrink-0"
        onClick={copy}
        aria-label={label}
        title={label}
      >
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </Button>
      <span className="sr-only" aria-live="polite">
        {copied ? gt("Copied to clipboard") : ""}
      </span>
    </>
  );
}
