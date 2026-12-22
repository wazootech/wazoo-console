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
import { PolicyLink } from "@/components/policy-link";
import { CountryField } from "@/components/country-field";
import {
  SignInProblem,
  type SignInProblemKind,
} from "@/components/sign-in-problem";
import { requestSignIn } from "@/lib/request-sign-in";
import type { SignupCountry } from "@/lib/signup-countries";

const privacyPolicyUrl = "https://docs.wazoo.dev/privacy-policy";
const termsUrl = "https://docs.wazoo.dev/terms";

/** SignInGate asks what a new account needs, then starts WorkOS sign-in. */
export function SignInGate({
  problem,
  countries,
}: {
  problem: SignInProblemKind | null;
  /** Null when the list could not be loaded; the field is then left out. */
  countries: SignupCountry[] | null;
}) {
  const gt = useGT();
  const [confirmed, setConfirmed] = useState(false);
  const [country, setCountry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(chosenCountry?: string) {
    if (!confirmed || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await requestSignIn(chosenCountry);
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
          {problem ? (
            <SignInProblem kind={problem} canChoose={countries !== null} />
          ) : null}
          <T>
            <p className="text-sm text-muted-foreground">
              We collect the minimum needed to run your account: your email
              address, display name and country. Usage data is tracked to meter
              and manage the platform. See our{" "}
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
          {countries ? (
            <CountryField
              countries={countries}
              value={country}
              onChange={setCountry}
            />
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button
            className="w-full"
            disabled={!confirmed || submitting || (!!countries && !country)}
            onClick={() => start(country)}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {gt("Continue to sign in")}
          </Button>
          {countries ? (
            <Button
              variant="outline"
              className="w-full"
              disabled={!confirmed || submitting}
              onClick={() => start()}
            >
              {gt("I already have an account")}
            </Button>
          ) : null}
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
