"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { T, useGT } from "gt-next";
import { requestSignIn } from "@/lib/request-sign-in";

const privacyPolicyUrl = "https://docs.wazoo.dev/privacy-policy";
const termsUrl = "https://docs.wazoo.dev/terms";

function PolicyLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-4 hover:opacity-80"
    >
      {children}
    </a>
  );
}

/** SignInGate starts sign-in; `failed` says the last try did not work. */
export function SignInGate({ failed = false }: { failed?: boolean }) {
  const gt = useGT();
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleContinue() {
    if (!confirmed || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await requestSignIn();
    if ("error" in result) {
      setError(
        result.error ?? gt("Could not start sign-in. Please try again."),
      );
    } else {
      window.location.assign(result.redirectTo);
    }
    setSubmitting(false);
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center px-4 outline-none"
    >
      <Card className="w-full max-w-md">
        <CardHeader>
          <T>
            <CardTitle>Welcome to Wazoo</CardTitle>
            <CardDescription>
              Wazoo is for people aged 13 and older. Under-13 accounts are not
              allowed without verifiable parental consent.
            </CardDescription>
          </T>
        </CardHeader>
        <CardContent className="space-y-4">
          {failed ? (
            <T>
              <p role="alert" className="text-sm text-destructive">
                Sign-in did not work. Please try again.
              </p>
            </T>
          ) : null}
          <T>
            <p className="text-sm text-muted-foreground">
              We collect the minimum needed to run your account: your email
              address and display name. Usage data is tracked to meter and
              manage the platform. See our{" "}
              <PolicyLink href={privacyPolicyUrl}>privacy policy</PolicyLink>{" "}
              and <PolicyLink href={termsUrl}>terms of service</PolicyLink>.
            </p>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 size-4 rounded border-input"
              />
              <span>
                I confirm I am at least 13 years old and have read the Wazoo{" "}
                <PolicyLink href={privacyPolicyUrl}>privacy policy</PolicyLink>{" "}
                and <PolicyLink href={termsUrl}>terms of service</PolicyLink>.
              </span>
            </label>
          </T>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button
            className="w-full"
            disabled={!confirmed || submitting}
            onClick={handleContinue}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {gt("Continue to sign in")}
          </Button>
          <T>
            <p className="text-center text-xs text-muted-foreground">
              We do not sell or share your personal information.{" "}
              <PolicyLink href={privacyPolicyUrl}>
                Do Not Sell or Share My Personal Information
              </PolicyLink>
            </p>
          </T>
        </CardContent>
      </Card>
    </main>
  );
}
