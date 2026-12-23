import { type Request, Response } from "miniflare";

export interface OutboundCall {
  method: string;
  url: string;
  body: string;
}

/** Every request a Worker made to a host nothing here stands in for. */
export const refused: OutboundCall[] = [];

/** refuse answers such a request and records it, which fails the test. */
export async function refuse(request: Request): Promise<Response> {
  const { method, url } = request;
  const body = request.bodyUsed ? "" : await request.text();
  refused.push({ method, url, body });
  const { hostname } = new URL(url);
  return new Response(`journeys: ${hostname} is not available here`, {
    status: 502,
  });
}
