"use client";

import { useGT } from "gt-next";

/** What went wrong with the last try, from `/sign-in/?error=`. */
export type SignInProblemKind = "failed" | "unfinished";

/** SignInProblem says why the person is back on the sign-in page. */
export function SignInProblem({
  kind,
  canChoose,
}: {
  kind: SignInProblemKind;
  /** False when the country list could not be loaded. */
  canChoose: boolean;
}) {
  const gt = useGT();
  const message =
    kind === "failed"
      ? gt("Sign-in did not work. Please try again.")
      : canChoose
        ? gt(
            "One more step: confirm your age and choose your country to create your account.",
          )
        : gt("Could not load the list of countries. Reload to try again.");
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
