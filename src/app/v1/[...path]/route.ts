import { cookies } from "next/headers";
import { getApiBaseUrl } from "@/lib/server-auth";
import { getTokenCookieName } from "@/lib/session-cookie";

// Only expose the management operations used by console pages.
const routes = {
  GET: [
    /^\/health$/,
    /^\/v1\/users\/me\/(?:plan|cloudflare|embedding-providers)$/,
    /^\/v1\/auth\/api-tokens$/,
    /^\/v1\/worlds(?:\/[^/]+(?:\/(?:usage|billing|auth\/tokens))?)?$/,
  ],
  POST: [
    /^\/v1\/users\/me\/billing\/(?:checkout|portal)$/,
    /^\/v1\/users\/me\/cloudflare\/(?:sign-in|recheck|finish|start-empty)$/,
    /^\/v1\/auth\/api-tokens$/,
    /^\/v1\/worlds(?:\/[^/]+\/auth\/tokens)?$/,
  ],
  PUT: [/^\/v1\/users\/me\/embedding-providers\/(?:openai|openrouter)$/],
  DELETE: [
    /^\/v1\/users\/me\/embedding-providers\/(?:openai|openrouter)$/,
    /^\/v1\/users\/me\/cloudflare$/,
    /^\/v1\/auth\/api-tokens\/[^/]+$/,
    /^\/v1\/worlds\/[^/]+(?:\/auth\/tokens\/[^/]+)?$/,
  ],
};

async function forward(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "");
  const method = request.method as keyof typeof routes;
  if (
    (/%(?:2f|5c|25)/i.test(path) &&
      !(method === "DELETE" && path.startsWith("/v1/auth/api-tokens/"))) ||
    !routes[method]?.some((rule) => rule.test(path))
  ) {
    return new Response(null, { status: 404 });
  }
  const token = (await cookies()).get(getTokenCookieName())?.value;
  if (!token)
    return Response.json(
      { error: { message: "Not signed in." } },
      { status: 401 },
    );
  const response = await fetch(`${await getApiBaseUrl()}${path}${url.search}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body:
      method === "POST" || method === "PUT" ? await request.text() : undefined,
    cache: "no-store",
    redirect: "manual",
  });
  if (response.status >= 300 && response.status < 400)
    return new Response(null, { status: 502 });
  return new Response(response.body, {
    status: response.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
