"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * CopyButton copies `text`. `label` says what that is, and must never contain
 * the text itself, which may be a secret.
 */
export function CopyButton({
  text,
  label,
  className,
}: {
  text: string;
  label: string;
  className?: string;
}) {
  const gt = useGT();
  // With the text, so that a new text doesn't look copied already.
  const [last, setLast] = useState<{ text: string; done: boolean } | null>(
    null,
  );
  const clicks = useRef(0);
  const result = last?.text === text ? last : null;

  async function copy() {
    const click = ++clicks.current;
    let done = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      done = false; // No permission, or no clipboard on this page.
    }
    if (click !== clicks.current) return; // A newer click has the message.
    const next = { text, done };
    setLast(next);
    if (done) {
      setTimeout(() => setLast((now) => (now === next ? null : now)), 2000);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={cn("size-6 shrink-0", className)}
        onClick={copy}
        aria-label={label}
        title={label}
      >
        {result?.done ? (
          <Check className="size-3" />
        ) : (
          <Copy className="size-3" />
        )}
      </Button>
      <span className="sr-only" aria-live="polite">
        {result?.done ? gt("Copied to clipboard") : ""}
      </span>
      {result && !result.done ? (
        // In a wrapping flex row, this goes on a line of its own.
        <span
          role="alert"
          className="order-last basis-full text-xs text-destructive"
        >
          {gt("Could not copy")}
        </span>
      ) : null}
    </>
  );
}
