import { join, resolve } from "node:path";

/** root is the console checkout. */
export const root = resolve(import.meta.dirname, "../..");

/** workDir holds the API checkouts and Worker bundles. It is gitignored. */
export const workDir = join(root, ".journeys");

/**
 * Fixed because the console bakes them in at build time: a console built for
 * a local API always calls the Worlds API on port 8787 (src/lib/utils.ts).
 */
export const urls = {
  console: "http://localhost:3000",
  api: "http://localhost:8080",
  data: "http://localhost:8787",
  workos: "http://localhost:4100",
  control: "http://localhost:4199",
  stripe: "http://localhost:4200",
  openai: "http://localhost:4201",
  cloudflare: "http://localhost:4202",
} as const;

export const portOf = (url: string) => Number(new URL(url).port);

/** consoleBuildEnv is the build-time configuration of the console under test. */
export const consoleBuildEnv = {
  NEXT_PUBLIC_API_URL: urls.api,
  NEXT_PUBLIC_WORKOS_REDIRECT_URI: `${urls.console}/callback`,
};

export type ApiRepo = "wazoo-api" | "worlds-api";

/** The people who can take part in one run, all approved for the alpha. */
export const people = Array.from(
  { length: 1_000 },
  (_, index) => `person-${index}@journeys.test`,
);

/**
 * Accounts from before this time can have 10 worlds, and later ones 1. It is in
 * the future, so that journeys can use several worlds.
 */
export const WORLD_LIMIT_SINCE = "2100-01-01T00:00:00.000Z";

/** The free plan's daily row budget here, so a test can reach it quickly. */
export const FREE_DAILY_ROWS = 2_000;
