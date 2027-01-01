import { type Request, type Response, fetch } from "miniflare";
import { visit } from "./cloudflare.ts";
import { urls } from "./config.ts";
import { type OutboundCall, refuse } from "./refused.ts";

/** Every request a Worker made to a host this stack fakes. */
export const mocked: OutboundCall[] = [];
const LOOPBACK = new Set(["localhost", "127.0.0.1"]);

/** Hosts that an emulator on this machine answers for. */
const EMULATORS: Record<string, string> = {
  "api.workos.com": urls.workos,
  "api.stripe.com": urls.stripe,
  "api.openai.com": urls.openai,
  "api.cloudflare.com": urls.cloudflare,
  "dash.cloudflare.com": urls.cloudflare,
};

/**
 * outbound handles every request the three Workers make. Loopback passes, a
 * host with an emulator goes to it, and a person's own Worker really runs.
 * Anything else is refused and recorded, so no test can reach a real service.
 */
export async function outbound(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (LOOPBACK.has(url.hostname)) return fetch(request);
  const { method } = request;
  const emulator = EMULATORS[url.hostname];
  if (emulator) {
    const body = method === "GET" ? undefined : await request.arrayBuffer();
    mocked.push({
      method,
      url: url.href,
      body: new TextDecoder().decode(body),
    });
    return fetch(`${emulator}${url.pathname}${url.search}`, {
      method,
      headers: request.headers,
      body,
    });
  }
  const own = url.hostname.endsWith(".workers.dev");
  return own ? visit(request, url) : refuse(request);
}
