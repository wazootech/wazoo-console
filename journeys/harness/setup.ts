// Fetches the two API repositories at the commits in pins.json and bundles
// every Worker the way `wrangler deploy` would, without deploying anything.
//
//   WAZOO_API_REF=main           use another commit, tag or branch
//   WORLDS_API_DIR=../worlds-api use a local checkout as it is
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import pins from "../pins.json" with { type: "json" };
import { consoleBuildEnv, root, workDir, type ApiRepo } from "./config.ts";

function run(cwd: string, command: string, args: string[], env = {}) {
  console.log(`> ${command} ${args.join(" ")}`);
  execFileSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
    // pnpm is a .cmd file on Windows, which only a shell can start.
    shell: process.platform === "win32" && command === "pnpm",
  });
}

// The config is named because Wrangler otherwise searches parent folders too.
function bundle(cwd: string, name: string, config: string) {
  const outdir = join(workDir, "bundles", name);
  run(cwd, "pnpm", [
    "exec",
    "wrangler",
    "deploy",
    "--config",
    config,
    "--dry-run",
    "--outdir",
    outdir,
  ]);
}

function pinned(repo: ApiRepo): string {
  const pin = pins.find((entry) => entry.startsWith(`${repo}@`));
  if (!pin) throw new Error(`pins.json has no commit for ${repo}`);
  return pin.slice(repo.length + 1);
}

function checkout(repo: ApiRepo): string {
  const prefix = repo.toUpperCase().replace("-", "_");
  const local = process.env[`${prefix}_DIR`];
  if (local) return resolve(root, local);

  const dir = join(workDir, "src", repo);
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, ".git"))) run(dir, "git", ["init", "--quiet"]);
  const ref = process.env[`${prefix}_REF`] ?? pinned(repo);
  const url = `https://github.com/wazootech/${repo}.git`;
  // TRIAL: what main will be once these pull requests are merged.
  const open = {
    "wazoo-api": ["e8c30e66b74a2bb31d144058de657b951676607b"],
    "worlds-api": [
      "bb893eddcc5fa09474f52738b00337e9c470806c",
      "cb3ddd4bb9fcad81090d448147325ec0a450d490",
    ],
  }[repo];
  run(dir, "git", ["fetch", "--quiet", url, ref, ...open]);
  run(dir, "git", ["checkout", "--quiet", "--force", ref]);
  const as = ["-c", "user.name=trial", "-c", "user.email=trial@localhost"];
  for (const one of open) {
    run(dir, "git", [...as, "merge", "--no-edit", one]);
  }
  run(dir, "git", ["log", "--oneline", "-8"]);
  // TRIAL: break the API, to see which journeys notice.
  if (repo === "wazoo-api") {
    for (const [file, from, to] of [
      ["tokens", "!granted.has(SCOPES.database) || ", ""],
      [
        "tokens",
        "mayCreateIndex: granted.has(SCOPES.index)",
        "mayCreateIndex: true",
      ],
      [
        "worker",
        'await place.api("PUT", scriptPath(place), form);',
        'if ((await findWorker(place)) === "none") await place.api("PUT", scriptPath(place), form);',
      ],
    ]) {
      const path = join(dir, "src/lib/cloudflare", `${file}.ts`);
      const code = readFileSync(path, "utf8");
      if (!code.includes(from)) throw new Error(`Nothing to break: ${from}`);
      writeFileSync(path, code.replace(from, to));
    }
    run(dir, "git", ["diff"]);
  }
  run(dir, "pnpm", ["install", "--frozen-lockfile", "--prefer-offline"]);
  return dir;
}

for (const repo of ["wazoo-api", "worlds-api"] as const) {
  bundle(checkout(repo), repo, "wrangler.toml");
}
if (!process.argv.includes("--apis-only")) {
  run(
    root,
    "pnpm",
    ["exec", "opennextjs-cloudflare", "build"],
    consoleBuildEnv,
  );
  bundle(root, "wazoo-console", "wrangler.jsonc");
}
