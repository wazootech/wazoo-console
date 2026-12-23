import type { Client } from "@wazootech/client";
import { errorWithStatus } from "@/lib/world-identity-parse";

// Hand-written until a client release has these endpoints (wazoo-api#250).

export type CloudflareState =
  | "NOT_CONNECTED"
  | "SETTING_UP"
  | "SETUP_FAILED"
  | "CONNECTED"
  | "UNREACHABLE"
  | "DATABASE_LOST"
  | "DATABASE_CHANGED"
  | "DISCONNECTED";

export interface CloudflareResources {
  databaseName: string | null;
  /** What restoring a deleted database needs. Missing in older answers. */
  databaseId?: string | null;
  /** Empty databases that Wazoo made while the real one was gone. */
  unusedDatabaseNames?: string[];
  workerNames: string[];
  indexName: string | null;
}

export interface CloudflareConnection {
  state: CloudflareState;
  /** Why the connection doesn't work, or why the last update failed. */
  problem: { code: string; message: string } | null;
  accountId: string | null;
  accountName: string | null;
  /** What Wazoo created in the account. Null means not created. */
  resources: CloudflareResources | null;
  worldCount: number;
  searchByMeaning: boolean;
  updateAvailable: boolean;
  databaseBytes: number | null;
  /** Workers that still accept a key that Wazoo has replaced. */
  oldWorkers?: string[];
  /** What someone else added to the database, in DATABASE_CHANGED. */
  databaseObjects?: string[];
  /** The last sign-in whose access Wazoo can't tell to have ended. */
  accessUnconfirmedTime?: string | null;
  /** Other accounts that still hold something that Wazoo created. */
  earlierAccounts?: Array<
    Pick<CloudflareConnection, "accountId" | "accountName" | "resources">
  >;
}

/** CloudflareProblem is an error, for ProblemNotice. */
export interface CloudflareProblem {
  /** The API's error code, or an empty string when it did not send one. */
  code: string;
  /** Set when Wazoo can't tell that its access ended. AccessNotice says it. */
  accessNotice?: string;
}

export interface CloudflareAccount {
  id: string;
  name: string;
}

export type CloudflareResult<T> =
  | { data: T; error?: undefined; code?: undefined; accounts?: undefined }
  | (CloudflareProblem & {
      data?: undefined;
      error: unknown;
      /** What to choose from, with CLOUDFLARE_ACCOUNT_CHOICE_NEEDED. */
      accounts?: CloudflareAccount[];
    });

const PATH = "/v1/users/me/cloudflare";

type Call =
  | { method: "get" | "delete"; path?: string }
  | { method: "post"; path: string; body: object };

async function request<T>(
  client: Client,
  call: Call,
  read: (body: unknown) => T | undefined,
): Promise<CloudflareResult<T>> {
  try {
    const result = await client[call.method]<unknown, unknown>({
      url: `${PATH}${call.path ?? ""}`,
      security: [{ scheme: "bearer", type: "http" }],
      ...(call.method === "post" && {
        headers: { "Content-Type": "application/json" },
        body: call.body,
      }),
    });
    const data = result.error === undefined ? read(result.data) : undefined;
    if (data !== undefined) return { data };
    const body = result.error as {
      error?: Partial<CloudflareProblem> & { accounts?: CloudflareAccount[] };
    } | null;
    return {
      error: errorWithStatus(result.error, result.response?.status),
      code: body?.error?.code ?? "",
      accounts: body?.error?.accounts,
      accessNotice: body?.error?.accessNotice,
    };
  } catch (error) {
    return { error, code: "" };
  }
}

const readConnection = (body: unknown) =>
  (body as { connection?: CloudflareConnection } | undefined)?.connection;

/** getConnection reads the connection; the API checks it each time. */
export const getConnection = (client: Client) =>
  request(client, { method: "get" }, readConnection);

/** startCloudflareSignIn returns the page at Cloudflare to send the person to. */
export const startCloudflareSignIn = (
  client: Client,
  options: { accountId?: string; replaceKey?: boolean },
) =>
  request(
    client,
    { method: "post", path: "/sign-in", body: options },
    (body) => {
      const url = (body as { url?: string } | undefined)?.url;
      return url?.startsWith("https://") ? url : undefined;
    },
  );

/** recheckCloudflare looks at the person's Cloudflare without a sign-in. */
export const recheckCloudflare = (client: Client) =>
  request(
    client,
    { method: "post", path: "/recheck", body: {} },
    readConnection,
  );

/** finishCloudflareSignIn does the setup. It can take over a minute. */
export const finishCloudflareSignIn = (
  client: Client,
  body: { state: string; code: string },
) =>
  request(client, { method: "post", path: "/finish", body }, (answer) => {
    const connection = readConnection(answer);
    const { accessNotice, databaseRestored } = (answer ?? {}) as {
      accessNotice?: string;
      /** Wazoo found the deleted database again, with its worlds. */
      databaseRestored?: boolean;
    };
    return connection && { connection, accessNotice, databaseRestored };
  });

/** disconnectCloudflare deletes Wazoo's key, and nothing in Cloudflare. */
export const disconnectCloudflare = (client: Client) =>
  request(client, { method: "delete" }, readConnection);

/**
 * startCloudflareEmpty gives up the lost worlds. The API refuses when their
 * number is not `lostWorlds`, the one that the person saw.
 */
export const startCloudflareEmpty = (client: Client, lostWorlds: number) =>
  request(
    client,
    { method: "post", path: "/start-empty", body: { lostWorlds } },
    readConnection,
  );
