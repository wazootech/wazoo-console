import type { Account } from "./cloudflare-account.ts";

/** Older than any version that Wazoo ever uploaded. */
const OLD = "0.0.1";

/** onlyWorker returns the Worker that Wazoo uploaded to an account. */
function onlyWorker(account: Account) {
  const [found, ...more] = account.scripts;
  if (!found || more.length) throw new Error("Not exactly one Worker");
  return found;
}

/** workerVersion asks the running Worker. It says it with every answer. */
export async function workerVersion(account: Account): Promise<string> {
  const [name] = onlyWorker(account);
  const worker = await account.worker(name);
  const answer = await worker?.fetch("http://worker/v1/status");
  await answer?.arrayBuffer();
  const version = answer?.headers.get("x-wazoo-connector");
  if (!version) throw new Error("The Worker didn't say its version");
  return version;
}

/** makeWorkerOld changes the version in the code of the uploaded Worker. */
export async function makeWorkerOld(account: Account) {
  const now = `"${await workerVersion(account)}"`;
  const [, script] = onlyWorker(account);
  const parts = script.code.split(now);
  if (parts.length !== 2) throw new Error(`Not exactly one ${now} in the code`);
  script.code = parts.join(`"${OLD}"`);
  return { accountId: account.id, version: OLD };
}
