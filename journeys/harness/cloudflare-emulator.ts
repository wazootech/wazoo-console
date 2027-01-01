import { createEmulator, defineEmulator } from "emulate";
import { accountOf, accounts } from "./cloudflare.ts";
import { cloudflareApi } from "./cloudflare-api.ts";
import { answerSignIn, exchange, signInPage } from "./cloudflare-sign-in.ts";
import { portOf, urls } from "./config.ts";
import { refused } from "./refused.ts";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** answerApi answers with the account that the sign-in's token belongs to. */
function answerApi(request: Request) {
  const sent = request.headers.get("authorization") ?? "";
  const token = sent.slice("Bearer ".length);
  const account = [...accounts.values()].find((one) => one.tokens.has(token));
  const url = new URL(request.url);
  return cloudflareApi(request, url, account, account?.tokens.get(token));
}

/** cloudflare stands in for Cloudflare's sign-in and API. */
const cloudflare = defineEmulator({
  name: "cloudflare",
  state: () => ({}),
  setup({ app }) {
    /** A call that nothing here knows fails the test that made it. */
    const unknown = ({ method, url }: Request) => {
      refused.push({ method, url, body: "" });
      return new Response("journeys: Cloudflare has no such call here", {
        status: 502,
      });
    };
    app.get("/oauth2/auth", (c) =>
      c.html(signInPage(new URL(c.req.url).searchParams)),
    );
    app.get("/answer", (c) => {
      const query = new URL(c.req.url).searchParams;
      return c.redirect(answerSignIn(query, accountOf), 303);
    });
    app.post("/oauth2/*", async (c) => {
      const url = new URL(c.req.url);
      const answer = await exchange(c.req.raw, url, accounts.values());
      return answer ?? unknown(c.req.raw);
    });
    for (const method of METHODS) {
      app.on(method, "/client/v4/*", async (c) => {
        return (await answerApi(c.req.raw)) ?? unknown(c.req.raw);
      });
    }
    app.notFound((c) => unknown(c.req.raw));
  },
});

export const serveCloudflare = () =>
  createEmulator({ service: cloudflare, port: portOf(urls.cloudflare) });
