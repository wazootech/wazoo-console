import { handleAuth } from "@workos-inc/authkit-nextjs";
import { cookies } from "next/headers";
import {
  ageCookieName,
  getDisplayName,
  mintPlatformToken,
} from "@/lib/server-auth";
import { setTokenCookie } from "@/lib/session-cookie";
import { emailNotVerifiedCode, requireVerifiedEmail } from "@/lib/workos-user";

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
    const errObj = error as { code?: string } | null | undefined;
    if (
      errObj?.code === "AGE_GATE_REQUIRED" ||
      errObj?.code === emailNotVerifiedCode
    ) {
      return new Response(null, {
        status: 303,
        headers: { Location: "/sign-in" },
      });
    }

    console.error("[AuthKit callback error]", error);
    // Anyone who follows the link sees this reply, so it carries nothing from
    // the error. The log line above keeps the details.
    return Response.json(
      {
        error: {
          code: "SIGN_IN_FAILED",
          message: "Sign-in failed. Try again.",
        },
      },
      { status: 500 },
    );
  },
});
