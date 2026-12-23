import { randomBytes } from "node:crypto";

const random = () => randomBytes(24).toString("hex");

/**
 * secrets are throwaway values made up for one run. Nothing is read from the
 * environment, so a real credential can't reach the stack.
 */
export const secrets = {
  platformAdminToken: `wzp_${random()}`,
  worldsAdminKey: `wzw_${random()}`,
  stripeSecretKey: `journeys-stripe-${random()}`,
  stripeWebhookSecret: `journeys-webhook-${random()}`,
  cookiePassword: random(),
  cloudflareClientId: `journeys-cloudflare-${random()}`,
  cloudflareClientSecret: `journeys-cloudflare-${random()}`,
  embeddingKek: randomBytes(32).toString("base64"),
};
