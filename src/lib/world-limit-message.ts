import type { useGT } from "gt-next";
import type { QuotaError } from "@/lib/quota-error";

/**
 * worldLimitMessage says in the person's language that their account has no
 * room for another world, or returns null for any other error. An API that does
 * not send the number yet gets a message without it.
 */
export function worldLimitMessage(
  gt: ReturnType<typeof useGT>,
  quota: QuotaError | null,
): string | null {
  if (quota?.reason !== "MAX_WORLDS_EXCEEDED") return null;
  const limit = quota.limitQuantity;
  if (limit === undefined) {
    return gt(
      "Your account can't have more worlds. Delete one to make room for another.",
    );
  }
  return limit === 1
    ? gt(
        "Your account can have 1 world. Delete it to make room for another. You can restore a deleted world for 30 days, once you have room.",
      )
    : gt(
        "Your account can have {limit} worlds. Delete one to make room for another.",
        { limit },
      );
}
