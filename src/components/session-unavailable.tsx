"use client";

import { useGT } from "gt-next";
import { ErrorCard } from "@/components/error-card";
import { Button } from "@/components/ui/button";

/** SessionUnavailable stands in for the page when the session check fails. */
export function SessionUnavailable() {
  const gt = useGT();
  return (
    <main id="main-content" className="mx-auto max-w-lg px-4 py-16">
      <ErrorCard
        message={gt(
          "The console can't reach Wazoo right now. You are still signed in.",
        )}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            {gt("Retry")}
          </Button>
        }
      />
    </main>
  );
}
