import { createHash, randomBytes } from "node:crypto";
import { type Request, Response } from "miniflare";
import type { Account } from "./cloudflare-account.ts";
import { urls } from "./config.ts";
import { secrets } from "./secrets.ts";

/** The permission that Wazoo asks for, for each part of the API. */
export const SCOPES: Record<string, string> = {
  d1: "d1.write",
  workers: "workers-scripts.admin",
  vectorize: "vectorize.write",
};
const CALLBACK = `${urls.console}/cloudflare/callback`;

/** Codes from the sign-in page. Each works once. */
const codes = new Map<
  string,
  { account: Account; allowed: string[]; challenge: string }
>();

const random = (prefix: string) =>
  `${prefix}-${randomBytes(12).toString("hex")}`;

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** signInPage is Cloudflare's page, where the person allows or declines. */
export function signInPage(query: URLSearchParams): string {
  const asked = {
    client_id: secrets.cloudflareClientId,
    redirect_uri: CALLBACK,
    response_type: "code",
    code_challenge_method: "S256",
    scope: Object.values(SCOPES).join(" "),
  };
  for (const [name, value] of Object.entries(asked)) {
    if (query.get(name) !== value) {
      throw new Error(`Cloudflare would refuse ${name}=${query.get(name)}`);
    }
  }
  const hidden = ["state", "code_challenge"].map(
    (name) =>
      `<input type="hidden" name="${name}" value="${escape(query.get(name) ?? "")}">`,
  );
  const permissions = Object.values(SCOPES).map(
    (scope) =>
      `<label><input type="checkbox" name="scope" value="${scope}" checked>${scope}</label>`,
  );
  return `<!doctype html><title>Fake Cloudflare</title><h1>Fake Cloudflare</h1>
    <form action="${urls.control}/cloudflare-answer">${hidden.join("")}
      <label>Account <input name="account" required></label>
      ${permissions.join("")}
      <button name="answer" value="allow">Authorize</button>
      <button name="answer" value="decline" formnovalidate>Decline</button>
    </form>`;
}

/** answerSignIn returns where Cloudflare sends the person after its page. */
export function answerSignIn(
  query: URLSearchParams,
  accountOf: (name: string) => Account,
): string {
  const back = new URLSearchParams({ state: query.get("state") ?? "" });
  if (query.get("answer") === "allow") {
    const code = random("code");
    codes.set(code, {
      account: accountOf(query.get("account") ?? ""),
      allowed: query.getAll("scope"),
      challenge: query.get("code_challenge") ?? "",
    });
    back.set("code", code);
  } else {
    back.set("error", "access_denied");
  }
  return `${CALLBACK}?${back}`;
}

/** exchange answers the two calls that wazoo-api makes about a sign-in. */
export async function exchange(
  request: Request,
  url: URL,
  accounts: Iterable<Account>,
): Promise<Response | null> {
  const { cloudflareClientId: id, cloudflareClientSecret: secret } = secrets;
  if (
    request.headers.get("authorization") !== `Basic ${btoa(`${id}:${secret}`)}`
  ) {
    return Response.json({ error: "invalid_client" }, { status: 401 });
  }
  const form = new URLSearchParams(await request.text());
  if (url.pathname === "/oauth2/revoke") {
    for (const account of accounts) account.tokens.delete(form.get("token")!);
    return new Response(null);
  }
  if (url.pathname !== "/oauth2/token") return null;
  const code = form.get("code") ?? "";
  const grant = codes.get(code);
  codes.delete(code);
  const challenge = createHash("sha256")
    .update(form.get("code_verifier") ?? "")
    .digest("base64url");
  if (grant?.challenge !== challenge || form.get("redirect_uri") !== CALLBACK) {
    return Response.json({ error: "invalid_grant" }, { status: 400 });
  }
  const token = random("token");
  grant.account.tokens.set(token, grant.allowed);
  return Response.json({
    access_token: token,
    token_type: "bearer",
    scope: grant.allowed.join(" "),
  });
}
