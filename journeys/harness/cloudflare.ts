import { type Request, Response } from "miniflare";
import { Account } from "./cloudflare-account.ts";
import { cloudflareApi } from "./cloudflare-api.ts";
import { ourVectors } from "./vectorize.ts";
import { answerSignIn, exchange } from "./cloudflare-sign-in.ts";
import { makeWorkerOld, workerVersion } from "./cloudflare-worker.ts";

const accounts = new Map<string, Account>();

/** accountOf returns the account with this name, and opens it the first time. */
function accountOf(name: string): Account {
  const account = accounts.get(name) ?? new Account(name);
  accounts.set(name, account);
  return account;
}

/** Passes a request on to a person's own Worker, as workers.dev does. */
async function visit(request: Request, url: URL): Promise<Response> {
  const [name, subdomain] = url.hostname.split(".");
  const account = [...accounts.values()].find(
    (one) => one.subdomain === subdomain,
  );
  const worker = await account?.worker(name);
  if (!worker) return new Response("There is nothing here", { status: 404 });
  const { method } = request;
  account?.asked.push(url.pathname);
  const headers = new Map(request.headers);
  // They belong to the connection that the request came in on.
  for (const name of ["host", "connection", "content-length"]) {
    headers.delete(name);
  }
  headers.delete("transfer-encoding");
  const answer = await worker.fetch(url.href, {
    method,
    headers: [...headers],
    body: method === "GET" ? undefined : await request.arrayBuffer(),
    redirect: "manual",
  });
  const kept = [...answer.headers].filter(
    ([name]) => !["content-encoding", "content-length"].includes(name),
  );
  const { status } = answer;
  return new Response(await answer.arrayBuffer(), { status, headers: kept });
}

/**
 * cloudflare stands in for Cloudflare: its sign-in, its API and the Workers in
 * people's accounts. It returns null for anything that it doesn't know.
 */
export async function cloudflare(
  request: Request,
  url: URL,
): Promise<Response | null> {
  if (url.hostname === "dash.cloudflare.com") {
    return exchange(request, url, accounts.values());
  }
  if (url.hostname === "api.cloudflare.com") {
    const sent = request.headers.get("authorization") ?? "";
    const token = sent.slice("Bearer ".length);
    const account = [...accounts.values()].find((one) => one.tokens.has(token));
    return cloudflareApi(request, url, account, account?.tokens.get(token));
  }
  return url.hostname.endsWith(".workers.dev") ? visit(request, url) : null;
}

/** leaveCloudflare returns where the sign-in page sends the person. */
export const leaveCloudflare = (query: URLSearchParams) =>
  answerSignIn(query, accountOf);

/** What a person can see or do in Cloudflare's dashboard. */
export const dashboard = {
  /** Also says how many sign-ins Wazoo has not given up. */
  "POST /cloudflare-account": async ({ account }: { account: string }) => {
    const { databases, tokens, scripts, indexes, calls } = accountOf(account);
    return {
      databases,
      openSignIns: tokens.size,
      workers: [...scripts.keys()],
      indexes: [...indexes.keys()],
      calls,
    };
  },
  /** Asks the only Worker in an account which version it is. */
  "POST /cloudflare-worker-version": ({ account }: { account: string }) =>
    workerVersion(accountOf(account)),
  "POST /trial-asked": async ({ account }: { account: string }) =>
    accountOf(account).asked,
  "POST /trial-slow": async ({ account }: { account: string }) => {
    accountOf(account).slowMs = 5_000;
  },
  "POST /cloudflare-old-worker": ({ account }: { account: string }) =>
    makeWorkerOld(accountOf(account)),
  /** Deletes a database, or restores it with the same ID. */
  "POST /cloudflare-delete": async (body: {
    account: string;
    uuid: string;
    deleted: boolean;
  }) => {
    const { databases } = accountOf(body.account);
    const found = databases.find(({ uuid }) => uuid === body.uuid);
    if (!found) throw new Error(`No database ${body.uuid}`);
    found.deleted = body.deleted;
  },
  /** Counts a world's vectors in an account's index, or in ours. */
  "POST /vectors": async (body: { world: string; account?: string }) =>
    (body.account ? accountOf(body.account).vectors : ourVectors).countOf(
      body.world,
    ),
  "POST /cloudflare-sql": async (body: {
    account: string;
    uuid: string;
    sql: string;
    params: string[];
  }) => {
    const { uuid, sql, params } = body;
    return (await accountOf(body.account).query(uuid, sql, params)).results;
  },
};

/** closeCloudflare stops every Worker that was uploaded. */
export const closeCloudflare = () =>
  Promise.all([...accounts.values()].map((account) => account.dispose()));
