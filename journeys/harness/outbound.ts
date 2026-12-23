import { type Request, type Response, fetch } from "miniflare";
import { cloudflare } from "./cloudflare.ts";
import { urls } from "./config.ts";
import { fakeEmbeddings } from "./embeddings.ts";
import { type OutboundCall, refuse } from "./refused.ts";
import { fakeStripe } from "./stripe.ts";

/** Every request a Worker made to a host this stack fakes. */
export const mocked: OutboundCall[] = [];
const LOOPBACK = new Set(["localhost", "127.0.0.1"]);

type Fake = (url: URL, method: string, body: string) => Response;

const FAKES: Record<string, Fake> = {
  "api.stripe.com": fakeStripe,
  "api.openai.com": fakeEmbeddings,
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
  const answer = await cloudflare(request, url);
  if (answer) return answer;
  const fake = FAKES[url.hostname];
  if (!fake) return refuse(request);
  const body = await request.text();
  mocked.push({ method, url: url.href, body });
  return fake(url, method, body);
}
