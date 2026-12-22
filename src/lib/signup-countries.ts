import { getApiBaseUrl } from "./server-auth";

/** A country a new account can be opened from, named in the page's language. */
export interface SignupCountry {
  code: string;
  name: string;
}

/**
 * getSignupCountries reads the list from the platform, which also enforces it.
 * Null means it could not be read: the page then leaves the field out, so
 * existing accounts can still sign in.
 */
export async function getSignupCountries(
  locale: string,
): Promise<SignupCountry[] | null> {
  try {
    const response = await fetch(`${await getApiBaseUrl()}/v1/auth/countries`, {
      signal: AbortSignal.timeout(5000),
      redirect: "manual",
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const { countries } = (await response.json()) as { countries: string[] };
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return countries
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  } catch (error) {
    console.error("Could not load the sign-up countries", error);
    return null;
  }
}
