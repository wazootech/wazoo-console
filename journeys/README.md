# Journey tests

These tests follow a person through the whole platform. They run the real
console, [wazoo-api](https://github.com/wazootech/wazoo-api) and
[worlds-api](https://github.com/wazootech/worlds-api) on your machine, each as
the Worker that Cloudflare would run. The tests in `e2e/` check the console
alone, against a mocked API.

```sh
pnpm install
pnpm exec playwright install chromium
pnpm run journeys:setup   # fetch and build everything
pnpm run test:journeys
```

Run setup again after you change the console. `journeys:setup --apis-only`
skips its build. OpenNext can't build on Windows: use Linux, macOS or WSL.

To click around yourself, run `pnpm run journeys:stack` and open
<http://localhost:3000>. The WorkOS page accepts any address from
`person-0@journeys.test` to `person-999@journeys.test`.

## Choose the API versions

[`pins.json`](pins.json) names the commit of each API. To try others without
editing it, set these for `journeys:setup`:

- `WAZOO_API_REF` or `WORLDS_API_REF`: a branch, tag or commit.
- `WAZOO_API_DIR` or `WORLDS_API_DIR`: a local checkout. Set it for
  `test:journeys` too.

## What is not real

| Service           | Stand-in                                                           |
| ----------------- | ------------------------------------------------------------------ |
| WorkOS            | `@workos/emulate`                                                  |
| Stripe            | `harness/stripe.ts`, on `emulate`: API, two pages, signed webhooks |
| OpenAI embeddings | `harness/embeddings.ts`, on `emulate`: words that share a meaning  |
| Vectorize         | `harness/vectorize.ts`: a binding, with vectors in memory          |
| Monaco's CDN      | The same files from `node_modules`                                 |

Databases are local D1, empty at each start. All credentials are made up at
startup. A Worker that calls any other host is refused, and the test fails, so
nothing here can reach production.

Four settings differ from production:

- worlds-api's per-client rate limit is off, because all tests share one address.
- The free plan's daily budget is 2,000 rows, so that a test can use it up.
- People on the Free plan can start a Pro checkout.
- Accounts can have 10 worlds, unless a test moves the account's start past
  `WORLD_LIMIT_SINCE`.

## Known bugs

A journey that fails because of a product bug is marked `test.fail` with the
reason. It turns red once the bug is fixed: then remove the mark.
