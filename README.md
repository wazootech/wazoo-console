# Wazoo Console

Management-plane UI for the Wazoo alpha.

## Local dev

```sh
pnpm install
pnpm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Sign in through WorkOS AuthKit. The local callback is
`http://localhost:3000/callback`.

Required environment:

```sh
WORKOS_CLIENT_ID="client_..."
WORKOS_API_KEY="sk_test_..."
WORKOS_COOKIE_PASSWORD="<at least 32 characters>"
NEXT_PUBLIC_WORKOS_REDIRECT_URI="http://localhost:3000/callback"
WAZOO_PLATFORM_ADMIN_TOKEN="wzp_..."
NEXT_PUBLIC_API_URL="http://localhost:8080"
```

Local auth uses the official [WorkOS Emulate](https://github.com/workos/emulate)
server instead of the real WorkOS API. We chose `@workos/emulate` over
general-purpose emulators (e.g. `vercel-labs/emulate`) because it is
purpose-built for WorkOS and stays feature-complete for AuthKit flows, MFA,
SSO, and webhooks. `vercel-labs/emulate` does not include a WorkOS service.

Start the emulator alongside the dev server:

```sh
pnpm run dev:emulate:workos
```

The emulator serves WorkOS at [http://localhost:4100](http://localhost:4100)
and accepts any `WORKOS_CLIENT_ID`. Sign in with the seeded test user:

| Email                 | Password |
| --------------------- | -------- |
| `developer@wazoo.dev` | `dev`    |

The `--interactive` flag serves browser login pages so the full AuthKit
redirect flow works locally. Seed users are defined in
`workos-emulate.config.yaml`.

## Health checks

- Local: `pnpm run health:local`

The `/api/health` endpoint returns `{ "status": "ok" }` and a `200` status.

## Environment files

- `.env.local` — local development secrets (gitignored).
- `.env.production` — production reference values (gitignored).
- `.env.local.example`, `.env.production.example` — committed templates.

## Deployment

Production deploys are human-in-the-loop. Do not deploy `console.wazoo.dev`
directly from a local shell for normal releases. Merge the reviewed PR: the QA
environment (`console-qa.wazoo.dev`) was retired on 2026-12-06.
Cloudflare Workers Builds is connected to this repository on the
`wazoo-console` Worker. On each push to `main` it runs format, lint, and
type checks, builds with the production `NEXT_PUBLIC_*` values, and deploys the
top-level Worker and custom domain. The commands and the build token are Worker
settings in the Cloudflare dashboard (Settings, Builds), and builds for other
branches are off. To redeploy the current head, retry its latest build on the
Worker's Deployments page.

The browser regression checks (`scripts/ui-regression.sh`) run only in GitHub's
required `verify` check, because the Cloudflare build image cannot run the
browser. Cloudflare does not wait for that check, so watch `verify` on `main`.

GitHub Actions deploys nothing and holds no Cloudflare or Infisical credential.

PR previews run on the separate `wazoo-console-preview` Worker
(`wrangler.preview.jsonc`), so a preview never holds a production credential.
Cloudflare Workers Builds deploys `main` to the `wazoo-console-preview` Worker
on every push. Only the production branch builds: builds for other branches
would run unmerged code with a token that can reach other Workers, so they stay
off. Its settings (the Worker's Settings, Builds): production branch `main`,
root directory `/`, build command `pnpm run build:preview`, deploy command
`npx wrangler@4 deploy -c wrangler.preview.jsonc`, non-production branch builds
off.

A branch preview is built with `pnpm run build:preview` (OpenNext does not
build on Windows; use WSL or Linux), then, signed in to the Wazoo Cloudflare
account, uploaded with Wrangler 4.135 or newer:

- **Main** deploys itself. To redeploy it by hand, from an up-to-date `main`:
  `npx wrangler@4 deploy -c wrangler.preview.jsonc`. This also attaches the
  `preview.console.wazoo.dev` base that Previews are served under.
- **A branch**: `npx wrangler@4 preview -c wrangler.preview.jsonc --name <name>`.
  It prints `https://<slug>.preview.console.wazoo.dev`; Cloudflare picks the
  slug (the `main` Preview is `main-lays`).

A preview's browser code calls `https://preview.api.wazoo.dev`, the API
preview Worker's main deployment, which allows `*.preview.console.wazoo.dev` by
CORS. The server code first tries the API Preview with the same slug
(`https://<slug>.preview.api.wazoo.dev`, `src/lib/preview-api.ts`), but a
Worker can't fetch another Worker's Preview, so today it always falls back.
Sign-in works because the preview Worker derives the WorkOS callback from the
request origin (`WORKOS_REDIRECT_FROM_ORIGIN`), and the WorkOS staging
environment allowlists `https://*.preview.console.wazoo.dev/callback`.

Preview secrets live in the Infisical `preview` environment, folder
`/wazoo-console-preview`. The Infisical sync of the same name puts them on the
Worker; a Preview reads the Preview base config instead, so copy each value
there too without printing it:

```sh
infisical run --env=preview --path=/wazoo-console-preview --   node -e "process.stdout.write(process.env.WORKOS_COOKIE_PASSWORD)" |
  npx wrangler@4 preview base-config secret put WORKOS_COOKIE_PASSWORD -c wrangler.preview.jsonc
```

Every page returns 500 until the folder also holds WorkOS staging keys
(`WORKOS_CLIENT_ID`, `WORKOS_API_KEY`); see `SECRETS.md`. Branch code runs with
that Worker's secrets, so treat write access to this repo as access to them.

Worker secrets are not GitHub secrets: the Infisical syncs keep them current.
See `SECRETS.md` for the inventory and rotation rules.

Required Cloudflare Worker secrets for `wazoo-console`:

```sh
WORKOS_CLIENT_ID
WORKOS_API_KEY
WORKOS_COOKIE_PASSWORD
WAZOO_PLATFORM_ADMIN_TOKEN
```

`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WORKOS_REDIRECT_URI` are set by the
Cloudflare build command to `https://api.wazoo.dev` and
`https://console.wazoo.dev/callback`. When the `Workers Builds: wazoo-console`
check passes, `post-deploy.yml` runs credential-free read-only GETs against
production; for a manual check, `https://console.wazoo.dev/api/health` must return
`{ "status": "ok" }`.

For a full sign-in verification, smoke test `https://console.wazoo.dev/` and
confirm it returns a `307` redirect to hosted WorkOS with the production callback
URI. The redirect lives on the protected routes: `/sign-in/` itself serves the
sign-in page with a `200`, and Next normalizes the trailing slash
(`/sign-in` -> `/sign-in/`).

## E2E tests

Playwright's console base URL defaults to http://localhost:3000; start the local server before `pnpm run test:e2e`; CI runs only the hermetic specs (mocked API, no credentials); `BASE_URL` should only be set to a hosted console when intentionally targeting that environment.

The [journey tests](journeys/README.md) run the console together with the real
wazoo-api and worlds-api, on your machine.
