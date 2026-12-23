import { createServer, type IncomingMessage } from "node:http";
import type { Miniflare } from "miniflare";
import { dashboard, leaveCloudflare } from "./cloudflare.ts";
import { signInPage } from "./cloudflare-sign-in.ts";
import { people, portOf, urls, type ApiRepo } from "./config.ts";
import { mocked } from "./outbound.ts";
import { refused } from "./refused.ts";
import { secrets } from "./secrets.ts";
import { cancelUrl, payCheckout, sendStripeEvent } from "./stripe.ts";

async function readJson(request: IncomingMessage) {
  let text = "";
  for await (const chunk of request) text += String(chunk);
  return JSON.parse(text || "{}");
}

const page = (body: string) =>
  `<!doctype html><title>Fake Stripe</title><h1>Fake Stripe</h1>${body}`;

type Workers = Record<ApiRepo, Miniflare>;

/**
 * serveControl lets tests do what no user can: read what the Workers sent out,
 * run the daily job, and age a row in a database. It also serves the pages
 * that Stripe would host.
 */
export function serveControl(workers: Workers) {
  let nextPerson = 0;
  const actions: Record<string, (body: never) => Promise<unknown>> = {
    ...dashboard,
    "GET /secrets": async () => secrets,
    "POST /person": async () => people[nextPerson++],
    "GET /outbound": async () => ({ mocked, refused }),
    "POST /sql": async (body: {
      repo: ApiRepo;
      sql: string;
      params: string[];
    }) => {
      const db = await workers[body.repo].getD1Database("DB");
      const { results } = await db
        .prepare(body.sql)
        .bind(...body.params)
        .all();
      return results;
    },
    "POST /daily-job": async () => {
      // Miniflare types this method only when Cloudflare's types are installed.
      const worker = (await workers["worlds-api"].getWorker()) as unknown as {
        scheduled: (options: { cron: string }) => Promise<unknown>;
      };
      return worker.scheduled({ cron: "0 0 * * *" });
    },
    "POST /stripe-event": async (body: { type: string; object: object }) => {
      await sendStripeEvent(body.type, body.object);
      return {};
    },
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", urls.control);
    const [, kind, id = ""] = url.pathname.split("/");
    try {
      const action = actions[`${request.method} ${url.pathname}`];
      if (action) {
        const result = await action((await readJson(request)) as never);
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(result ?? null));
      } else if (kind === "checkout" && url.searchParams.has("pay")) {
        response.writeHead(303, { location: await payCheckout(id) }).end();
      } else if (kind === "checkout") {
        response.setHeader("content-type", "text/html");
        response.end(
          page(`<a href="?pay">Pay</a> <a href="${cancelUrl(id)}">Back</a>`),
        );
      } else if (kind === "cloudflare-sign-in") {
        response.setHeader("content-type", "text/html");
        response.end(signInPage(url.searchParams));
      } else if (kind === "cloudflare-answer") {
        const location = leaveCloudflare(url.searchParams);
        response.writeHead(303, { location }).end();
      } else if (kind === "portal") {
        response.setHeader("content-type", "text/html");
        const back = url.searchParams.get("return_url");
        const customer = url.searchParams.get("customer");
        response.end(page(`<p>${customer}</p><a href="${back}">Return</a>`));
      } else {
        response.writeHead(404).end();
      }
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  server.listen(portOf(urls.control), "localhost");
  return server;
}
