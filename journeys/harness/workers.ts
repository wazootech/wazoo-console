import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Miniflare, type WorkerOptions } from "miniflare";
import {
  unstable_getMiniflareWorkerOptions,
  unstable_splitSqlQuery,
} from "wrangler";
import {
  FREE_DAILY_ROWS,
  NEW_ACCOUNTS_SINCE,
  portOf,
  root,
  urls,
  workDir,
  type ApiRepo,
} from "./config.ts";
import { outbound } from "./outbound.ts";
import { secrets } from "./secrets.ts";
import { ourVectors } from "./vectorize.ts";

/** repoDir is where setup.ts put an API repository. */
const repoDir = (repo: ApiRepo) => {
  const local = process.env[`${repo.toUpperCase().replace("-", "_")}_DIR`];
  return local ? resolve(root, local) : join(workDir, "src", repo);
};

/** Runs one bundled Worker on its port, configured by its own Wrangler file. */
async function serve(
  name: string,
  config: string,
  script: string,
  url: string,
  overrides: Partial<WorkerOptions>,
  helpers: WorkerOptions[] = [],
): Promise<Miniflare> {
  const { workerOptions } = unstable_getMiniflareWorkerOptions(config);
  const modulesRoot = join(workDir, "bundles", name);
  // Listed by hand: Miniflare's own search stops at a computed import(). The
  // entry point comes first.
  const files = readdirSync(modulesRoot).filter((f) => /\.(js|wasm)$/.test(f));
  files.sort((a, b) => Number(b === script) - Number(a === script));
  const main = {
    ...workerOptions,
    name,
    modulesRoot,
    modules: files.map((file) => ({
      type: file.endsWith(".js") ? "ESModule" : "CompiledWasm",
      path: join(modulesRoot, file),
    })),
    outboundService: outbound,
    ...overrides,
  } as WorkerOptions;
  const mf = new Miniflare({
    host: "localhost",
    port: portOf(url),
    workers: [main, ...helpers],
  });
  await mf.ready;
  return mf;
}

export function serveWorldsApi(): Promise<Miniflare> {
  const config = join(repoDir("worlds-api"), "wrangler.toml");
  const overrides = {
    d1Databases: { DB: "worlds-api" },
    vectorize: {},
    wrappedBindings: { VECTORIZE_INDEX: "fake-vectorize" },
    bindings: {
      EMBEDDING_KEK_V1: secrets.embeddingKek,
      WAZOO_ENV: "dev",
      WORLDS_API_ADMIN_KEY: secrets.worldsAdminKey,
      CORS_ORIGINS: urls.console,
      // Every test shares one address, which the per-client limit counts.
      RATE_LIMIT_RPM: "0",
      // One for each of Playwright's workers, which share this one isolate.
      SPARQL_MAX_CONCURRENT: "2",
    },
  };
  return serve("worlds-api", config, "index.js", urls.data, overrides, [
    ourVectors.binding(),
  ]);
}

export async function serveWazooApi(): Promise<Miniflare> {
  const dir = repoDir("wazoo-api");
  const config = join(dir, "wrangler.toml");
  const mf = await serve("wazoo-api", config, "index.js", urls.api, {
    d1Databases: { DB: "wazoo-api" },
    bindings: {
      WAZOO_ENV: "dev",
      API_BASE_URL: urls.api,
      CONSOLE_URL: urls.console,
      WORLDS_API_URL: urls.data,
      WORLDS_API_ADMIN_KEY: secrets.worldsAdminKey,
      WAZOO_PLATFORM_ADMIN_TOKEN: secrets.platformAdminToken,
      WORKOS_API_KEY: "sk_test_default",
      WORKOS_CLIENT_ID: "client_journeys",
      STRIPE_SECRET_KEY: secrets.stripeSecretKey,
      STRIPE_WEBHOOK_SECRET: secrets.stripeWebhookSecret,
      STRIPE_PRICE_ID: "price_journeys",
      CLOUDFLARE_CONNECT_ENABLED: "true",
      CLOUDFLARE_OAUTH_CLIENT_ID: secrets.cloudflareClientId,
      CLOUDFLARE_OAUTH_CLIENT_SECRET: secrets.cloudflareClientSecret,
      WORLD_LIMIT_SINCE: NEW_ACCOUNTS_SINCE,
      PLAN_FREE_DAILY_ROW_WRITES: String(FREE_DAILY_ROWS),
    },
  });
  const db = await mf.getD1Database("DB");
  const schema = readFileSync(join(dir, "schema.sql"), "utf8");
  for (const statement of unstable_splitSqlQuery(schema)) {
    await db.prepare(statement).run();
  }
  return mf;
}

/** The console as Cloudflare runs it: the OpenNext Worker in workerd. */
export function serveConsole(): Promise<Miniflare> {
  const config = join(root, "wrangler.jsonc");
  return serve("wazoo-console", config, "worker.js", urls.console, {
    bindings: {
      WAZOO_API_URL: urls.api,
      WAZOO_PLATFORM_ADMIN_TOKEN: secrets.platformAdminToken,
      WORKOS_API_KEY: "sk_test_default",
      WORKOS_CLIENT_ID: "client_journeys",
      WORKOS_API_HOSTNAME: "localhost",
      WORKOS_API_PORT: String(portOf(urls.workos)),
      WORKOS_API_HTTPS: "false",
      WORKOS_COOKIE_PASSWORD: secrets.cookiePassword,
    },
  });
}
