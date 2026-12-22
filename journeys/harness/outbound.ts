import { type Request, Response, fetch } from "miniflare";
import { people, urls } from "./config.ts";
import { fakeEmbeddings } from "./embeddings.ts";
import { fakeStripe } from "./stripe.ts";

export interface OutboundCall {
  method: string;
  url: string;
  body: string;
}

/** Every request a Worker made to a host this stack fakes. */
export const mocked: OutboundCall[] = [];
/** Every request a Worker made to a host nothing here stands in for. */
export const refused: OutboundCall[] = [];

const LOOPBACK = new Set(["localhost", "127.0.0.1"]);

type Fake = (url: URL, method: string, body: string) => Response;

const FAKES: Record<string, Fake> = {
  "api.stripe.com": fakeStripe,
  "api.openai.com": fakeEmbeddings,
  "oauth2.googleapis.com": () =>
    Response.json({ access_token: "journeys", expires_in: 3600 }),
  // The alpha sign-up sheet: columns B to E, approval in the last one.
  "sheets.googleapis.com": () =>
    Response.json({ values: people.map((email) => [email, "", "", "TRUE"]) }),
};

/**
 * outbound handles every request the three Workers make. Loopback passes, the
 * WorkOS API goes to the emulator, and a few hosts are faked. Anything else is
 * refused and recorded, so no test can reach a real service.
 */
export async function outbound(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (LOOPBACK.has(url.hostname)) return fetch(request);
  const { method } = request;
  if (url.hostname === "api.workos.com") {
    return fetch(`${urls.workos}${url.pathname}${url.search}`, {
      method,
      headers: request.headers,
      body: method === "GET" ? undefined : await request.text(),
    });
  }
  const call = { method, url: url.href, body: await request.text() };
  const fake = FAKES[url.hostname];
  if (fake) {
    mocked.push(call);
    return fake(url, method, call.body);
  }
  refused.push(call);
  return new Response(`journeys: ${url.hostname} is not available here`, {
    status: 502,
  });
}
