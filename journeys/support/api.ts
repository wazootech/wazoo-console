import type { BrowserContext } from "@playwright/test";
import { fetchRetryingServerBusy } from "../../src/lib/server-busy";
import { urls } from "../harness/config";
import { expect } from "./test";

export const SESSION_COOKIE = "__Host-wazoo_console_token";

/** Answer is an API response with its body already read. */
export interface Answer {
  status: number;
  text: string;
  /** The body as JSON, for a test to look into. */
  json: <T>() => T;
}

/**
 * send retries once when worlds-api is busy, as the Console and the CLI do.
 * Tests share one instance, which runs one SPARQL request at a time.
 */
async function send(
  url: string,
  token: string,
  method: string,
  body?: object,
): Promise<Answer> {
  const response = await fetchRetryingServerBusy(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, text, json: () => JSON.parse(text) };
}

/** platform calls wazoo-api with a platform token. */
export const platform = (
  token: string,
  method: string,
  path: string,
  body?: object,
) => send(`${urls.api}/v1${path}`, token, method, body);

/** data calls worlds-api with a world token. */
export const data = (
  token: string,
  method: string,
  path: string,
  body?: object,
) => send(`${urls.data}/worlds/${path}`, token, method, body);

/** importInto imports text of one content type and expects success. */
export async function importInto(
  token: string,
  world: string,
  contentType: string,
  text: string,
) {
  const body = { contentType, data: text };
  const answer = await data(token, "POST", `${world}/import`, body);
  expect(answer.status, answer.text).toBe(200);
  return answer.json<{ imported: { quads: number; chunks: number } }>()
    .imported;
}

/** sparql runs a query or update and expects it to be accepted. */
export async function sparql(token: string, world: string, query: string) {
  const answer = await data(token, "POST", `${world}/sparql`, { query });
  expect(answer.status, answer.text).toBe(200);
  return answer;
}

/** sessionToken reads the platform token behind a signed-in browser. */
export async function sessionToken(context: BrowserContext) {
  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name === SESSION_COOKIE);
  if (!session) throw new Error("Nobody is signed in");
  return session.value;
}
