import { createHmac, randomUUID } from "node:crypto";
import { createEmulator, defineEmulator } from "emulate";
import { portOf, urls } from "./config.ts";
import { secrets } from "./secrets.ts";

/** A subscription with this ID can't be cancelled, as when Stripe is down. */
export const STUCK_SUBSCRIPTION = "sub_stuck";

type Checkout = Record<string, string>;

const page = (body: string) =>
  `<!doctype html><title>Fake Stripe</title><h1>Fake Stripe</h1>${body}`;

/** stripe answers wazoo-api's three calls and serves Stripe's two pages. */
const stripe = defineEmulator({
  name: "stripe",
  state: () => ({ checkouts: {} as Record<string, Checkout> }),
  setup({ app, state }) {
    app.post("/v1/checkout/sessions", async (c) => {
      const id = `cs_${randomUUID()}`;
      const form = new URLSearchParams(await c.req.text());
      state.checkouts[id] = Object.fromEntries(form);
      return c.json({ id, url: `${urls.stripe}/checkout/${id}` });
    });
    app.post("/v1/billing_portal/sessions", async (c) => {
      const form = new URLSearchParams(await c.req.text());
      const query = new URLSearchParams({
        customer: form.get("customer") ?? "",
        return_url: form.get("return_url") ?? "",
      });
      return c.json({ url: `${urls.stripe}/portal?${query}` });
    });
    app.delete("/v1/subscriptions/:id", (c) =>
      c.req.param("id") === STUCK_SUBSCRIPTION
        ? c.json({ error: { message: "Try later." } }, 500)
        : c.json({ status: "canceled" }),
    );
    app.get("/checkout/:id", async (c) => {
      const form = state.checkouts[c.req.param("id")];
      if (!form) return c.text("Unknown checkout", 404);
      if (c.req.query("pay") === undefined) {
        const back = form.cancel_url;
        return c.html(
          page(`<a href="?pay">Pay</a> <a href="${back}">Back</a>`),
        );
      }
      await sendStripeEvent("checkout.session.completed", {
        mode: form.mode,
        payment_status: "paid",
        client_reference_id: form.client_reference_id,
        customer: `cus_${randomUUID()}`,
        subscription: `sub_${randomUUID()}`,
      });
      return c.redirect(form.success_url, 303);
    });
    app.get("/portal", (c) => {
      const back = c.req.query("return_url");
      const customer = c.req.query("customer");
      return c.html(page(`<p>${customer}</p><a href="${back}">Return</a>`));
    });
  },
});

export const serveStripe = () =>
  createEmulator({ service: stripe, port: portOf(urls.stripe) });

/** sendStripeEvent delivers a signed webhook to wazoo-api, as Stripe would. */
export async function sendStripeEvent(type: string, object: object) {
  const body = JSON.stringify({
    id: `evt_${randomUUID()}`,
    type,
    data: { object },
  });
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secrets.stripeWebhookSecret)
    .update(`${time}.${body}`)
    .digest("hex");
  const response = await fetch(`${urls.api}/v1/stripe/webhook`, {
    method: "POST",
    headers: { "stripe-signature": `t=${time},v1=${signature}` },
    body,
  });
  if (!response.ok) throw new Error(`Webhook ${type}: ${response.status}`);
}
