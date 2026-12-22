#!/usr/bin/env bash
# All requests stay on loopback.
set -euo pipefail
pnpm exec opennextjs-cloudflare build
base=http://localhost:8788
node scripts/ui-platform.mjs &
platform=$!
pnpm exec wrangler dev --local --port 8788 --ip 127.0.0.1 --show-interactive-dev-session=false \
  --var WAZOO_API_URL:http://127.0.0.1:3101 \
  --var NEXT_PUBLIC_WORKOS_REDIRECT_URI:$base/callback \
  --var WORKOS_CLIENT_ID:client_preview_placeholder \
  --var WORKOS_API_KEY:sk_test_preview_placeholder \
  --var WORKOS_COOKIE_PASSWORD:preview-cookie-password-at-least-32-bytes &
worker=$!
trap 'kill "$worker" "$platform" 2>/dev/null || true' EXIT
curl -fsS --retry 30 --retry-delay 1 --retry-connrefused "$base/api/health/" >/dev/null
cookie=__Host-wazoo_console_token=e2e-platform-token
check() {
  local expected=$1 path=$2 code
  shift 2
  code=$(curl -sS -o /dev/null -w '%{http_code}' -b "$cookie" "$base$path" "$@")
  echo "$path $code"
  [[ "$code" == "$expected" ]]
}
check 200 /worlds/
check 307 /sign-in/
check 200 /api/auth/session/
check 403 /v1/worlds/ -X POST -H 'Origin: https://sibling.test'
check 201 /v1/worlds/ -H "Origin: $base" -d '{}'
check 200 /api/auth/logout/ -H "Origin: $base" -X POST
cookie=__Host-wazoo_console_token=made-up
check 307 /worlds/
check 401 /api/auth/session/
