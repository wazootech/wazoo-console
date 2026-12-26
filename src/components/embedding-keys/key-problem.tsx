"use client";

import { useGT } from "gt-next";
import { NOT_ALLOWED } from "@/lib/embedding-keys";

/** KeyProblem says why something failed. `text` is for all but a 403. */
export function KeyProblem({ code, text }: { code: string; text: string }) {
  const gt = useGT();
  return (
    <p role="alert" className="text-sm text-red-400">
      {code === NOT_ALLOWED
        ? gt(
            "Your sign-in does not allow Wazoo to manage your embedding keys. Sign out, then sign in again.",
          )
        : text}
    </p>
  );
}
