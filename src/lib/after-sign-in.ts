const key = "wazoo_after_sign_in";
const CLOUDFLARE = "cloudflare";

/** The only place other than the worlds that a sign-in can lead to. */
export type AfterSignIn = typeof CLOUDFLARE;

/** rememberCloudflare makes the next sign-in in this tab lead to Settings. */
export function rememberCloudflare() {
  try {
    window.sessionStorage.setItem(key, CLOUDFLARE);
  } catch {
    // Without storage the sign-in leads to the worlds, as usual.
  }
}

/** takeAfterSignIn reads the place once, so that later sign-ins forget it. */
export function takeAfterSignIn(): AfterSignIn | undefined {
  try {
    const value = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    return value === CLOUDFLARE ? CLOUDFLARE : undefined;
  } catch {
    return undefined;
  }
}
