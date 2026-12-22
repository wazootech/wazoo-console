import { signOut } from "@workos-inc/authkit-nextjs";
import { endSession } from "@/lib/end-session";

/** GET completes WorkOS logout, including older tabs whose POST was cancelled. */
export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 403 });
  await endSession();
  await signOut({ returnTo: new URL("/sign-in/", request.url).href });
}
