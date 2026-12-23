"use client";

import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { rememberCloudflare } from "@/lib/after-sign-in";
import type { CloudflareProblem } from "@/lib/cloudflare/connection";
import { problemText } from "@/lib/cloudflare/problem-text";
import { AccessNotice } from "./access-notice";

/** ProblemNotice says what went wrong. An old session gets a way to renew it. */
export function ProblemNotice({
  problem: { code, databaseCopies, accessNotice },
}: {
  problem: CloudflareProblem;
}) {
  const gt = useGT();
  const { logout } = useAuth();
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-red-400">
        {problemText(gt, code)}
      </p>
      {databaseCopies?.length ? (
        <div className="text-sm">
          <p>{gt("Copies, which Wazoo doesn't use:")}</p>
          <ul className="list-disc pl-5">
            {databaseCopies.map(({ id, name }) => (
              <li key={id} className="break-words">
                {name} ({id})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {accessNotice ? <AccessNotice /> : null}
      {code === "CLOUDFLARE_SESSION_REQUIRED" ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            rememberCloudflare();
            logout();
          }}
        >
          {gt("Sign in to Wazoo again")}
        </Button>
      ) : null}
      {code === "CLOUDFLARE_SUBDOMAIN_MISSING" ? (
        <a
          href="https://dash.cloudflare.com/?to=/:account/workers-and-pages"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm underline underline-offset-4"
        >
          {gt("Open Workers & Pages (new tab)")}
        </a>
      ) : null}
    </div>
  );
}
