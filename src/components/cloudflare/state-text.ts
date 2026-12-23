import type { GTTranslationOptions } from "gt-next";
import type { CloudflareConnection } from "@/lib/cloudflare/connection";
import { signInHelps } from "@/lib/cloudflare/sign-in-helps";

type Translate = (s: string, o?: GTTranslationOptions) => string;

/** stateLabel is the short name of the state, for the badge. */
export function stateLabel(
  gt: Translate,
  { state }: CloudflareConnection,
): string {
  switch (state) {
    case "NOT_CONNECTED":
      return gt("Not connected");
    case "SETTING_UP":
      return gt("Setting up");
    case "SETUP_FAILED":
      return gt("Setup not finished");
    case "CONNECTED":
      return gt("Connected");
    case "UNREACHABLE":
      return gt("Not working");
    case "DATABASE_LOST":
      return gt("Database lost");
    case "DATABASE_CHANGED":
      return gt("Database changed");
    case "DISCONNECTED":
      return gt("Disconnected");
  }
}

/** stateText says what the state means for the person's worlds. */
export function stateText(
  gt: Translate,
  connection: CloudflareConnection,
): string {
  const { state, worldCount } = connection;
  switch (state) {
    case "NOT_CONNECTED":
      return gt(
        "Store your new worlds in your own Cloudflare account. The Console stays the same.",
      );
    case "SETTING_UP":
      return gt(
        "Wazoo is setting up your Cloudflare account. This can take over a minute. You can leave this page and come back.",
      );
    case "SETUP_FAILED":
      return gt("The setup of your Cloudflare account is not finished.");
    case "CONNECTED":
      return gt("Your new worlds are stored in your Cloudflare account.");
    case "UNREACHABLE":
      return gt("Wazoo can't reach your worlds in Cloudflare now.");
    case "DATABASE_LOST":
      if (hasCopy(connection)) {
        return gt("Wazoo can't reach your worlds in Cloudflare now.");
      }
      return gt(
        "The Wazoo database was deleted or emptied in Cloudflare. Restore it there, under any name, then connect Cloudflare again. A deleted one can be restored within 7 days after it was deleted. If you start empty instead, you give up its worlds for good.",
      );
    case "DATABASE_CHANGED":
      return gt(
        "Someone changed the Wazoo database in your Cloudflare account, so Wazoo has stopped using it. Remove what was added, or restore the database in Cloudflare. Then check again.",
      );
    case "DISCONNECTED":
      return worldCount > 0
        ? gt(
            "Wazoo deleted nothing in Cloudflare. Connect the same account again to use the worlds stored there. If the Wazoo database was deleted or emptied, restore it in Cloudflare first. A deleted database can be restored within 7 days after it was deleted.",
          )
        : gt("No worlds are stored there. You can connect any account.");
  }
}

/** UNFINISHED is not a fault: Wazoo ends a "start empty" by itself. */
export const UNFINISHED = "CLOUDFLARE_START_EMPTY_UNFINISHED";

/**
 * hasCopy is true when a copy of the lost database is still in the account. It
 * can hold the only worlds that are left, so nobody may start empty then.
 */
export const hasCopy = ({ problem }: Pick<CloudflareConnection, "problem">) =>
  problem?.code === "CLOUDFLARE_DATABASE_UNCLEAR";

/** faultOf is the problem that the person has to know or act on, if any. */
export const faultOf = ({ problem }: Pick<CloudflareConnection, "problem">) =>
  problem?.code === UNFINISHED ? null : problem;

/**
 * unreplacedIn lists the Workers whose old key is not fully replaced. After
 * disconnecting there are none: a Worker is still there, but nothing is unfinished.
 */
export const unreplacedIn = ({
  state,
  oldWorkers,
}: Pick<CloudflareConnection, "state" | "oldWorkers">) =>
  state === "DISCONNECTED" ? [] : (oldWorkers ?? []);

/**
 * canDisconnect is also true after an attempt to connect again failed: it can
 * have left a new key, which only disconnecting deletes.
 */
export const canDisconnect = (
  connection: Pick<CloudflareConnection, "state" | "problem">,
) =>
  connection.state === "DISCONNECTED"
    ? faultOf(connection) !== null
    : connection.state !== "NOT_CONNECTED";

/**
 * signInLabel says what a new sign-in to Cloudflare does now. It is null when
 * a sign-in does not help. `needed` is true when the API asked for one.
 */
export function signInLabel(
  gt: Translate,
  connection: CloudflareConnection,
  needed: boolean,
): string | null {
  const { state } = connection;
  const problem = faultOf(connection);
  const useless = problem && !signInHelps(problem.code);
  // Restoring the database comes first. The sign-in then finds it.
  if (state === "DATABASE_LOST") return gt("Connect Cloudflare again");
  if (needed || (unreplacedIn(connection).length > 0 && !useless)) {
    return gt("Sign in to Cloudflare again");
  }
  switch (state) {
    case "NOT_CONNECTED":
      return gt("Connect Cloudflare");
    case "SETUP_FAILED":
      return useless ? null : gt("Continue the setup");
    case "DISCONNECTED":
      return gt("Connect again");
    case "UNREACHABLE":
      return useless ? null : gt("Sign in to Cloudflare again");
    case "CONNECTED":
      if (useless) return null;
      if (connection.updateAvailable || problem) return gt("Update");
      return connection.searchByMeaning ? null : gt("Allow search by meaning");
    default:
      return null;
  }
}
