import type { ApiRepo } from "../harness/config";
import { urls } from "../harness/config";
import type { OutboundCall } from "../harness/outbound";
import type { secrets } from "../harness/secrets";

/** call asks the control server, which only runs next to the stack. */
export async function call<T>(method: string, path: string, body?: object) {
  const response = await fetch(`${urls.control}${path}`, {
    method,
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
  return (await response.json()) as T;
}

/** getSecrets returns the made-up credentials of the running stack. */
export const getSecrets = () => call<typeof secrets>("GET", "/secrets");

/** newEmail returns the address of a person no other test uses. */
export const newEmail = () => call<string>("POST", "/person");

/** getOutbound lists what the Workers sent to anything but each other. */
export const getOutbound = () =>
  call<{ mocked: OutboundCall[]; refused: OutboundCall[] }>("GET", "/outbound");

/** sql reads or ages rows directly, for states that take days to reach. */
export const sql = <T>(repo: ApiRepo, query: string, ...params: string[]) =>
  call<T[]>("POST", "/sql", { repo, sql: query, params });

/** runDailyJob runs the cron that purges expired worlds. */
export const runDailyJob = () => call("POST", "/daily-job");

/** stripeEvent makes the fake Stripe deliver a signed webhook. */
export const stripeEvent = (type: string, object: object) =>
  call("POST", "/stripe-event", { type, object });
