import { createServer, type IncomingMessage } from "node:http";
import type { Miniflare } from "miniflare";
import { dashboard, leaveCloudflare } from "./cloudflare.ts";
import { signInPage } from "./cloudflare-sign-in.ts";
import { people, portOf, urls, type ApiRepo } from "./config.ts";
import { mocked } from "./outbound.ts";
import { refused } from "./refused.ts";
import { secrets } from "./secrets.ts";
import { sendStripeEvent } from "./stripe.ts";

async function readJson(request: IncomingMessage) {
  let text = "";
  for await (const chunk of request) text += String(chunk);
  return JSON.parse(text || "{}");
}

type Workers = Record<ApiRepo, Miniflare>;

/**
 * serveControl lets tests do what no user can: read what the Workers sent out,
 * run the daily job, and age a row in a database.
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
    const [, kind] = url.pathname.split("/");
    try {
      const action = actions[`${request.method} ${url.pathname}`];
      if (action) {
        const result = await action((await readJson(request)) as never);
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(result ?? null));
      } else if (kind === "cloudflare-sign-in") {
        response.setHeader("content-type", "text/html");
        response.end(signInPage(url.searchParams));
      } else if (kind === "cloudflare-answer") {
        const location = leaveCloudflare(url.searchParams);
        response.writeHead(303, { location }).end();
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
