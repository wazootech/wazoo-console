import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { fetchUser } from "@/lib/server-auth";
import { clearTokenCookies, getTokenCookieName } from "@/lib/session-cookie";

export async function GET() {
  const cookieStore = await cookies();
  const storedToken = cookieStore.get(getTokenCookieName())?.value;
  if (!storedToken) {
    return NextResponse.json(
      { error: { message: "Not signed in." } },
      { status: 401 },
    );
  }

  const user = await fetchUser(storedToken).catch(() => undefined);
  if (user === undefined)
    return NextResponse.json(
      { error: { message: "Session check unavailable." } },
      { status: 503 },
    );
  if (!user) {
    const res = NextResponse.json(
      { error: { message: "Session expired." } },
      { status: 401 },
    );
    clearTokenCookies(res.cookies);
    return res;
  }

  return NextResponse.json(
    { user },
    { headers: { "Cache-Control": "no-store" } },
  );
}
