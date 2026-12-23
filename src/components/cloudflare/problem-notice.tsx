"use client";

import { useGT } from "gt-next";
import type { CloudflareProblem } from "@/lib/cloudflare/connection";
import { problemText } from "@/lib/cloudflare/problem-text";

/** ProblemNotice says what went wrong and what to do. */
export function ProblemNotice({
  problem: { code, accessNotice },
}: {
  problem: CloudflareProblem;
}) {
  const gt = useGT();
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-red-400">
        {problemText(gt, code)}
      </p>
      {accessNotice ? <p className="text-sm">{accessNotice}</p> : null}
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
