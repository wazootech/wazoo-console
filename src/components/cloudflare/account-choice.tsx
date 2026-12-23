"use client";

import { useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import type { CloudflareAccount } from "@/lib/cloudflare/connection";
import { AccessNotice } from "./access-notice";
import { ProblemNotice } from "./problem-notice";
import { useCloudflareSignIn } from "./use-cloudflare-sign-in";

/**
 * AccountChoice asks which account to use. The choice needs one more sign-in,
 * because Wazoo keeps no access between two sign-ins.
 */
export function AccountChoice({
  accounts,
  accessNotice,
}: {
  accounts: CloudflareAccount[];
  accessNotice?: string;
}) {
  const gt = useGT();
  const [accountId, setAccountId] = useState<string>();
  const { leave, leaving, problem } = useCloudflareSignIn();
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void leave({ accountId });
      }}
    >
      <p role="status" className="text-sm text-muted-foreground">
        {gt(
          "You gave access to more than one Cloudflare account. Choose one, then sign in to Cloudflare once more.",
        )}
      </p>
      {accessNotice ? <AccessNotice /> : null}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">
          {gt("Where should Wazoo store your worlds?")}
        </legend>
        {accounts.map(({ id, name }) => (
          <label
            key={id}
            className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm"
          >
            <input
              type="radio"
              name="account"
              className="mt-1"
              required
              checked={accountId === id}
              onChange={() => setAccountId(id)}
            />
            <span className="min-w-0">
              {name}
              <span className="block break-all text-xs text-muted-foreground">
                {id}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {problem ? <ProblemNotice problem={problem} /> : null}
      <Button type="submit" disabled={leaving}>
        {gt("Continue to Cloudflare")}
      </Button>
    </form>
  );
}
