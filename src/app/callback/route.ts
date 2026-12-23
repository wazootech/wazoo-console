import { handleAuth } from "@workos-inc/authkit-nextjs";
import { cookies } from "next/headers";
import {
  ageCookieName,
  countryCookieName,
  getDisplayName,
  mintPlatformToken,
} from "@/lib/server-auth";
import { setTokenCookie } from "@/lib/session-cookie";
import { emailNotVerifiedCode, requireVerifiedEmail } from "@/lib/workos-user";

const accountAnswerCodes = new Set([
  "AGE_GATE_REQUIRED",
  "COUNTRY_REQUIRED",
  "COUNTRY_NOT_AVAILABLE",
]);

function seeOther(location: string) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

export const GET = handleAuth({
  returnPathname: "/worlds",
  onSuccess: async ({ user }) => {
    const email = requireVerifiedEmail(user);
    const cookieStore = await cookies();
    const ageConfirmed = cookieStore.get(ageCookieName)?.value === "1";
    const token = await mintPlatformToken({
      email,
      displayName: getDisplayName({
        email,
        firstName: user.firstName,
        lastName: user.lastName,
      }),
      ageConfirmed,
      country: cookieStore.get(countryCookieName)?.value,
    });

    if (ageConfirmed) {
      cookieStore.delete(ageCookieName);
    }
    cookieStore.delete(countryCookieName);

    setTokenCookie(cookieStore, token);
  },
  onError: async ({ error }) => {
    const code = (error as { code?: string } | null | undefined)?.code;
    if (code === emailNotVerifiedCode) return seeOther("/sign-in");
    // A new person who has not answered what an account needs, or whose country
    // is not available. WorkOS stays signed in, so answering finishes it.
    if (code && accountAnswerCodes.has(code)) {
      return seeOther("/sign-in/?error=unfinished");
    }
    // The platform has no place left for a new account.
    if (code === "ALPHA_FULL") return seeOther("/sign-in/?error=full");

    console.error("[AuthKit callback error]", error);
    // Anyone who follows the link sees the page, so the URL carries nothing
    // from the error. The log line above keeps the details.
    return seeOther("/sign-in/?error=failed");
  },
});
