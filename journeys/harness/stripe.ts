import { createHmac, randomUUID } from "node:crypto";
import { Response } from "miniflare";
import { urls } from "./config.ts";
import { secrets } from "./secrets.ts";

/** A subscription with this ID can't be cancelled, as when Stripe is down. */
export const STUCK_SUBSCRIPTION = "sub_stuck";

const checkouts = new Map<string, URLSearchParams>();

/** fakeStripe answers the three Stripe calls that wazoo-api makes. */
export function fakeStripe(url: URL, method: string, body: string): Response {
  const form = new URLSearchParams(body);
  if (method === "POST" && url.pathname === "/v1/checkout/sessions") {
    const id = `cs_${randomUUID()}`;
    checkouts.set(id, form);
    return Response.json({ id, url: `${urls.control}/checkout/${id}` });
  }
  if (method === "POST" && url.pathname === "/v1/billing_portal/sessions") {
    const query = new URLSearchParams({
      customer: form.get("customer") ?? "",
      return_url: form.get("return_url") ?? "",
    });
    return Response.json({ url: `${urls.control}/portal?${query}` });
  }
  if (method === "DELETE" && url.pathname.startsWith("/v1/subscriptions/")) {
    return url.pathname.endsWith(STUCK_SUBSCRIPTION)
      ? Response.json({ error: { message: "Try later." } }, { status: 500 })
      : Response.json({ status: "canceled" });
  }
  return Response.json({ error: { message: "Not faked" } }, { status: 404 });
}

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

/** payCheckout completes a checkout and returns where Stripe sends the user. */
export async function payCheckout(id: string): Promise<string> {
  const form = checkouts.get(id);
  if (!form) throw new Error(`Unknown checkout ${id}`);
  const customer = `cus_${randomUUID()}`;
  const subscription = `sub_${randomUUID()}`;
  await sendStripeEvent("checkout.session.completed", {
    mode: form.get("mode"),
    payment_status: "paid",
    client_reference_id: form.get("client_reference_id"),
    customer,
    subscription,
  });
  return form.get("success_url") ?? "";
}

export const cancelUrl = (id: string) =>
  checkouts.get(id)?.get("cancel_url") ?? "";
