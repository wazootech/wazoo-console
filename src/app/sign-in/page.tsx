import { getLocale } from "gt-next/server";
import { SignInGate } from "@/components/sign-in-gate";
import { getSignupCountries } from "@/lib/signup-countries";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  return (
    <SignInGate
      problem={error === "failed" || error === "unfinished" ? error : null}
      countries={await getSignupCountries(await getLocale())}
    />
  );
}
