import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { originRedirectUri } from "@/lib/redirect-uri";
import { ageCookieName, countryCookieName } from "@/lib/server-auth";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    ageConfirmed?: unknown;
    country?: unknown;
    after?: unknown;
  };

  if (body.ageConfirmed !== true) {
    return NextResponse.json(
      {
        error: {
          code: "AGE_GATE_REQUIRED",
          message:
            "You must confirm that you are at least 13 years old to use Wazoo.",
        },
      },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  } as const;
  cookieStore.set(ageCookieName, "1", options);
  // The platform checks the country itself, and only for a new account.
  if (typeof body.country === "string" && /^[A-Z]{2}$/.test(body.country)) {
    cookieStore.set(countryCookieName, body.country, options);
  } else {
    cookieStore.delete(countryCookieName);
  }

  const redirectUri = originRedirectUri(request.url);
  const url = await getSignInUrl({
    ...(redirectUri && { redirectUri }),
    ...(body.after === "cloudflare" && { returnTo: "/settings/" }),
  });
  return NextResponse.json({ url });
}
