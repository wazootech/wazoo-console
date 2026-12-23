import { getLocale } from "gt-next/server";
import { SignInGate } from "@/components/sign-in-gate";
import { getSignupCountries } from "@/lib/signup-countries";

const problems = ["failed", "unfinished", "full"] as const;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  return (
    <SignInGate
      problem={problems.find((kind) => kind === error) ?? null}
      countries={await getSignupCountries(await getLocale())}
    />
  );
}
