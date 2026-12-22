import { NextResponse } from "next/server";
import type { NextRequest, NextFetchEvent } from "next/server";
import { authkitProxy } from "@workos-inc/authkit-nextjs";
import { originRedirectUri } from "@/lib/redirect-uri";
import { fetchUser } from "@/lib/server-auth";
import { clearTokenCookies, getTokenCookieName } from "@/lib/session-cookie";

const proxyOptions = {
  middlewareAuth: {
    enabled: true,
    unauthenticatedPaths: [
      "/sign-in",
      "/callback",
      "/api/auth/bypass",
      "/api/auth/sign-in",
      "/api/health",
    ],
  },
};
const proxy = authkitProxy(proxyOptions);

export default async function middleware(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const pathname = request.nextUrl.pathname.replace(/\/$/, "");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    request.headers.get("origin") !== request.nextUrl.origin
  ) {
    return new NextResponse(null, { status: 403 });
  }

  if (
    pathname.startsWith("/v1/") ||
    pathname === "/health" ||
    pathname === "/sign-out" ||
    (pathname.startsWith("/api/") &&
      !proxyOptions.middlewareAuth.unauthenticatedPaths.includes(pathname))
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(getTokenCookieName())?.value;
  if (token && pathname !== "/callback" && !pathname.startsWith("/api/")) {
    const user = await fetchUser(token).catch(() => undefined);
    if (user === undefined) {
      if (pathname === "/sign-in") return NextResponse.next();
      return new NextResponse("Session check unavailable. Try again later.", {
        status: 503,
      });
    }
    if (!user) {
      const response = NextResponse.redirect(new URL("/sign-in", request.url));
      clearTokenCookies(response.cookies);
      return response;
    }
    if (pathname === "/login" || pathname === "/sign-in") {
      return NextResponse.redirect(new URL("/worlds", request.url));
    }
    return NextResponse.next();
  }

  // WorkOS opens from /sign-in, after the age and country a new account needs.
  if (!proxyOptions.middlewareAuth.unauthenticatedPaths.includes(pathname)) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }

  // Preview Workers derive the WorkOS callback from the request origin.
  const redirectUri = originRedirectUri(request.url);
  return redirectUri
    ? authkitProxy({ ...proxyOptions, redirectUri })(request, event)
    : proxy(request, event);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
