import type { GTTranslationOptions } from "gt-next";
import type { EmbeddingCredential } from "@/lib/embedding-keys";

type Translate = (s: string, o?: GTTranslationOptions) => string;

/** keyLabel is the short name of a key's state, for the badge. */
export function keyLabel(gt: Translate, key?: EmbeddingCredential): string {
  switch (key?.status) {
    case "active":
      return gt("Key saved");
    case "invalid":
      return gt("Key refused");
    case "revoked":
      return gt("Key removed");
    default:
      return gt("No key");
  }
}

/** keyText says what is known about a key, and what to do about it. */
export function keyText(
  gt: Translate,
  provider: string,
  locale: string,
  key?: EmbeddingCredential,
): string {
  const day = (time: string) =>
    new Date(time).toLocaleDateString(locale, { dateStyle: "long" });
  switch (key?.status) {
    case "active":
      return gt("Saved on {date}. The key ends in {last4}.", {
        date: day(key.rotateTime ?? key.createTime),
        last4: key.last4,
      });
    case "invalid":
      return gt(
        "{provider} refused the key that ends in {last4} several times in a row, so Wazoo stopped using it. Check the key and its spending limit at {provider}. Then replace it here, or save the same key again.",
        { provider, last4: key.last4 },
      );
    case "revoked":
      return key.revokeTime
        ? gt("You removed the key on {date}.", { date: day(key.revokeTime) })
        : gt("You removed the key.");
    default:
      return gt("You have not saved a key from {provider}.", { provider });
  }
}
