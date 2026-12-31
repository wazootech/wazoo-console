# Secret Registry

## Canonical source: Infisical

As of 2026-09-10, the canonical source for all runtime secrets is the
[Infisical](https://infisical.com) project `wazoo-n-jx-j`. That project's
topology — its environments, folder layout, live inventory, the Cloudflare
Worker syncs, and the rule for where a new secret goes — is recorded in the
private company wiki, `wazootech/brain.wazoo.dev`
(`wiki/Infisical_(Vault).md`).

- There is no `dev` environment in the vault. Local development brings its own
  resources: a gitignored `.env.local` copied from `.env.local.example` (the
  WorkOS emulator values there are placeholders, not credentials). Never copy
  vault values (`qa`, `prod`) into local files, or between machines or
  environments by hand.
- GitHub Actions reads no vault secret and deploys nothing. Production deploys run
  in Cloudflare Workers Builds, with a build token held by Cloudflare. Worker
  runtime secrets are published by the Infisical syncs.
- Secret values are never documented here — only their names, owners, and
  rotation dates.

## wazoo-console

The console Worker sync (`wazoo-console` prod) reads the vault folder
`/wazoo-console` and publishes exactly the four values below (measured
2026-10-18).

The preview Worker sync (`wazoo-console-preview`) reads `/wazoo-console-preview`
in the `preview` environment (wazootech/workspace#99). It holds
`WAZOO_PLATFORM_ADMIN_TOKEN` and `WORKOS_COOKIE_PASSWORD`, both preview-only.
It needs `WORKOS_CLIENT_ID` and `WORKOS_API_KEY` from the WorkOS staging
environment; until they are added, every preview page returns 500. Never copy
the production WorkOS keys there.

The QA environment was retired on 2026-12-06 and its `wazoo-console-qa` Worker
deleted. The Infisical `qa` environment no longer holds anything previews read
and is being removed. The owner removes the Infisical sync that still targets
the deleted `wazoo-console-qa` script.

| Secret                     | Prod Worker | Rotated    | Security Rule                                                                    |
| -------------------------- | ----------- | ---------- | -------------------------------------------------------------------------------- |
| WORKOS_CLIENT_ID           | yes         | 2026-09-10 | Client ID of the WorkOS environment used.                                        |
| WORKOS_API_KEY             | yes         | 2026-09-10 | Key of the same environment.                                                     |
| WORKOS_COOKIE_PASSWORD     | yes         | 2026-09-10 | Environment-specific random 32-byte secret.                                      |
| WAZOO_PLATFORM_ADMIN_TOKEN | yes         | 2026-09-10 | MUST be distinct per environment. Prod token connects only to `api.wazoo.dev`.   |

`CLOUDFLARE_API_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_KEY`, `WORLDS_API_ADMIN_KEY` and
`RESEND_API_KEY` used to be bound here by the old root-scope sync. No console
code reads them, and they were deleted on 2026-10-18.
The deploy credential lives only at vault folder `/ci`.

Last audited: 2026-10-18

## WorkOS environment variables

| Variable                          | Value                                       | Notes                                                                                   |
| --------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_WORKOS_REDIRECT_URI` | Prod: `https://console.wazoo.dev/callback`  | Inlined at build time via Webpack. Set as env var before `next build`.                  |
| `NEXT_PUBLIC_API_URL`             | Prod: `https://api.wazoo.dev`               | Inlined at build time. Preview Worker: `https://preview.api.wazoo.dev` (fallback). |
| `WAZOO_PREVIEW`                   | Preview Worker: `true`; else unset          | Enables same-alias API preview selection (`src/lib/preview-api.ts`).                    |
| `WORKOS_REDIRECT_URI`             | Auto-derived from `NEXT_PUBLIC_*`           | Used by `@workos-inc/authkit-nextjs` middleware.                                        |
| `E2E_AUTH_BYPASS_ENABLED`         | Local opt-in only; Workers: unset           | Runtime-only gate for `POST /api/auth/bypass` (see below).                              |

## Bypass auth gate

`POST /api/auth/bypass` (`src/app/api/auth/bypass/route.ts`) is a
passwordless-session backdoor for local dev use: possession of any valid platform
token that resolves via `/v1/users/me` yields a console session. It is only
mounted when the runtime var `E2E_AUTH_BYPASS_ENABLED === "true"`; otherwise it
returns 404.

- **Production Worker** (`console.wazoo.dev`): var unset -> route disabled.
- **Preview Worker** (`*.preview.console.wazoo.dev`): var unset -> route
  disabled.
- **QA Worker**: retired and deleted on 2026-12-06.
- **Local dev**: opt-in via `.env.local` (`E2E_AUTH_BYPASS_ENABLED=true`);
  unset by default.

## WorkOS environments and redirect URIs

| URI                                     | Default | Notes                   |
| --------------------------------------- | ------- | ----------------------- |
| `http://localhost:3000/callback`        | no      | Local dev               |
| `https://console-qa.wazoo.dev/callback` | no      | Retired QA Worker       |
| `https://console.wazoo.dev/callback`    | yes     | Production              |
| `https://console.wazoo.tech/callback`   | no      | Legacy/alternate domain |

The default is the redirect WorkOS uses when a flow starts outside the console,
such as the password-reset email link. It must be the production URL: with the
local URL as the default, a password reset ended on `localhost:3000/callback`.
Sign-in started from the console passes its own `redirect_uri`, so previews and
local dev are not affected.

The WorkOS project has two environments, **Production** and **QA** (a sandbox),
each with its own client ID, API key, and redirect list. These WorkOS
environments are separate from the retired QA Worker. Measured 2026-11-20:
`console.wazoo.dev` sends sign-in to the Production client ID, so the table above is the QA environment's list and
the Production environment's list differs (its default is `localhost:3000`). PR
previews (`https://<slug>.preview.console.wazoo.dev/callback`, registered as a
wildcard in the QA environment only) use the QA environment's client ID and API
key, never Production's, so a branch-built Worker never holds the production
key.

To change the default, replace the whole list (the command takes every URI, not
a single one) and dry-run first:

```sh
npx workos authkit redirect-uris set --uri <uri> [--uri <uri> ...] --default <uri> --dry-run
```

## AuthKit settings (QA environment)

| Setting                     | Value                              |
| --------------------------- | ---------------------------------- |
| Email verification required | `true`                             |
| Password auth               | enabled                            |
| GitHub OAuth                | enabled                            |
| Google OAuth                | enabled                            |
| Magic auth                  | enabled                            |
| MFA                         | Off                                |
| Waitlist                    | disabled                           |
| Sign-up                     | allowed                            |
| Password minimum length     | 10                                 |
| Password minimum strength   | 3                                  |
| Turnstile CAPTCHA           | enabled (blocks headless browsers) |

## Build configuration

- **Build command**: `next build --webpack` (NOT Turbopack — Turbopack breaks OpenNext chunking)
- **OpenNext config**: `open-next.config.ts` with `defineCloudflareConfig({})` — `buildCommand` is ignored by OpenNext
- **Worker size**: ~6284 KiB (webpack) vs ~3817 KiB (turbopack)

## MCP servers (workspace opencode.json)

| Server          | Type   | URL                          | Auth  | Notes                                 |
| --------------- | ------ | ---------------------------- | ----- | ------------------------------------- |
| workos          | remote | `https://mcp.workos.com/mcp` | OAuth | User management, branding, audit logs |
| mintlify        | remote | `https://mcp.mintlify.com`   | OAuth | Documentation read/write, PR creation |
| chrome-devtools | local  | npx chrome-devtools-mcp      | none  | Browser debugging, screenshots        |

Tokens stored in `~/.local/share/opencode/mcp-auth.json`. These are per-user, not shared — each developer authenticates independently. Do not commit this file.

## Deployment flow

1. Push to `main` triggers a Cloudflare Workers Build
2. The build command sets the `NEXT_PUBLIC_*` values for the production build
3. The build uses the token Cloudflare holds; nothing is fetched from the vault
4. `wrangler deploy` uploads the Worker
5. Continuous secrets sync is owned by the Infisical Cloudflare Workers Secret
   Syncs configured in the Infisical dashboard (see the vault record in
   `wazootech/brain.wazoo.dev`); deploys no longer set worker secrets by hand
6. Runtime vars in `wrangler.jsonc` provide non-build-time config

## Local emulator (`@workos/emulate`)

Local dev uses the official `@workos/emulate` package instead of the real
WorkOS API:

- **Seed**: `workos-emulate.config.yaml` defines test users.
- **Port**: `localhost:4100` (configurable via `--port`).
- **API key**: `sk_test_default` (any value works).
- **Interactive mode**: `--interactive` flag serves HTML login pages for browser
  testing.
- **Script**: `npm run dev:emulate:workos` starts the emulator.

We use `@workos/emulate` rather than general-purpose alternatives such as
`vercel-labs/emulate` because it is maintained by WorkOS and stays
feature-complete for AuthKit login, MFA, SSO, and webhook flows.
`vercel-labs/emulate` does not emulate WorkOS.

## Checklist before a sign-in change

Manual testing is required because Cloudflare Turnstile CAPTCHA on the hosted
WorkOS auth pages blocks headless browser automation.

1. **Sign-in redirect**: signed out, `https://console.wazoo.dev/` redirects to
   `/sign-in/`, and "Continue to sign in" opens the WorkOS page with
   `redirect_uri=https%3A%2F%2Fconsole.wazoo.dev%2Fcallback`.
2. **Full login flow (manual)**: Complete email/password or OAuth sign-in on
   the WorkOS hosted page, confirm redirect back to the console, and confirm
   the session persists across navigation.
3. **Open sign-up**: Confirm a new email can create an account, and that it must
   confirm its age and choose a country first.
4. **Sign-out**: Confirm sign-out clears the session and does not leave a
   redirect loop.
5. **Data-plane smoke**: Create a World, import data, run a SPARQL query, and
   verify results render.

## Known issues

- **Turnstile blocks automated testing**: Cloudflare Turnstile CAPTCHA on WorkOS auth pages prevents headless browser testing. Manual testing required. Not an issue locally — the emulator has no CAPTCHA.
- **Email verification required**: New users must verify email before first login. WorkOS sandbox email delivery may be unreliable. Not an issue locally — seed users have `email_verified: true`.
- **Module-scope env vars**: `@workos-inc/authkit-nextjs` reads `process.env` at module scope. Webpack build inlines values correctly; Turbopack did not. No longer a local concern — the emulator is tolerant of env-var quirks.
