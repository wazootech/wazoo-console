import type { User } from "@wazootech/client";

/** SessionResult separates a refused session from a check that could not run. */
export type SessionResult =
  | { status: "signed-in"; user: User }
  | { status: "signed-out" | "unavailable"; user: null };

const retryDelayMs = 1000;

async function requestSession(): Promise<SessionResult> {
  try {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    if (response.status === 401) return { status: "signed-out", user: null };
    if (!response.ok) return { status: "unavailable", user: null };
    const { user } = (await response.json()) as { user: User };
    return { status: "signed-in", user };
  } catch {
    return { status: "unavailable", user: null };
  }
}

/** loadSession checks the session, trying once more when the check fails. */
export async function loadSession(): Promise<SessionResult> {
  const first = await requestSession();
  if (first.status !== "unavailable") return first;
  await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  return requestSession();
}
