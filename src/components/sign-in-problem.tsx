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
    <div role="alert" className="space-y-1 text-sm">
      <p className="text-destructive">{message}</p>
      {kind === "unfinished" ? (
        // A plain link: signing out needs a page load from this origin.
        <a
          href="/sign-out/"
          className="text-primary underline underline-offset-4 hover:opacity-80"
        >
          {gt("Use another account")}
        </a>
      ) : null}
    </div>
  );
}
