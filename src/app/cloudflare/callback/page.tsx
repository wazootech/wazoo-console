import { AppShell } from "@/components/app-shell";
import { FinishConnection } from "@/components/cloudflare/finish-connection";

type Param = string | string[] | undefined;
const one = (value: Param) => (typeof value === "string" ? value : null);

/** Cloudflare sends the person here after its sign-in page. */
export default async function CloudflareCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: Param; code?: Param; error?: Param }>;
}) {
  const { state, code, error } = await searchParams;
  return (
    <AppShell>
      <FinishConnection
        state={one(state)}
        code={one(code)}
        error={one(error)}
      />
    </AppShell>
  );
}
