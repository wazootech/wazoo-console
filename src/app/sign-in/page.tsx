import { SignInGate } from "@/components/sign-in-gate";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  return <SignInGate failed={(await searchParams).error === "failed"} />;
}
