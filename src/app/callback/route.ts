import { handleAuth } from "@workos-inc/authkit-nextjs";
import { cookies } from "next/headers";
import {
  ageCookieName,
  getDisplayName,
  mintPlatformToken,
} from "@/lib/server-auth";
import { setTokenCookie } from "@/lib/session-cookie";
import { emailNotVerifiedCode, requireVerifiedEmail } from "@/lib/workos-user";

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
    });

    if (ageConfirmed) {
      cookieStore.delete(ageCookieName);
    }

    setTokenCookie(cookieStore, token);
  },
  onError: async ({ error }) => {
    const code = (error as { code?: string } | null | undefined)?.code;
    if (code === "AGE_GATE_REQUIRED" || code === emailNotVerifiedCode) {
      return seeOther("/sign-in");
    }

    console.error("[AuthKit callback error]", error);
    // Anyone who follows the link sees the page, so the URL carries nothing
    // from the error. The log line above keeps the details.
    return seeOther("/sign-in/?error=failed");
  },
});
