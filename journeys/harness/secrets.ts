import { generateKeyPairSync, randomBytes } from "node:crypto";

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
  embeddingKek: randomBytes(32).toString("base64"),
};

/** fakeServiceAccount is a Google service account whose key works nowhere. */
export function fakeServiceAccount(): string {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return JSON.stringify({
    client_email: "journeys@journeys.test",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}
