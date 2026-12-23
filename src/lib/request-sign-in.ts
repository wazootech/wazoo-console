import { takeAfterSignIn } from "./after-sign-in";

/**
 * Starts sign-in, with the country for a new account or none for an existing
 * one; resolves to where to send the browser, or an error. `error` is null when
 * the server gave no message, so the caller can show a translated default. The path ends in a slash because the server redirects without it.
 */
export async function requestSignIn(
  country?: string,
): Promise<{ redirectTo: string } | { error: string | null }> {
  try {
    const res = await fetch("/api/auth/sign-in/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        ageConfirmed: true,
        country,
        after: takeAfterSignIn(),
      }),
    });
    const body = (await res.json().catch(() => {
      throw new Error("Could not read the sign-in response as JSON");
    })) as {
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !body.url) {
      return { error: body.error?.message ?? null };
    }
    return { redirectTo: body.url };
  } catch (err) {
    console.error("Could not start sign-in", err);
    return { error: null };
  }
}
