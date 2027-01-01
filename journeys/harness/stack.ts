// Runs the whole platform on this machine: the console, wazoo-api, worlds-api
// and the emulators. Playwright starts it; `pnpm run journeys:stack` keeps it
// open so you can click around. Run `pnpm run journeys:setup` first.
import { createEmulator } from "@workos/emulate";
import { closeCloudflare } from "./cloudflare.ts";
import { serveCloudflare } from "./cloudflare-emulator.ts";
import { portOf, urls } from "./config.ts";
import { serveControl } from "./control.ts";
import { serveOpenai } from "./embeddings.ts";
import { serveStripe } from "./stripe.ts";
import { serveConsole, serveWazooApi, serveWorldsApi } from "./workers.ts";

const workos = await createEmulator({
  port: portOf(urls.workos),
  interactiveAuth: true,
});
const stripe = await serveStripe();
const openai = await serveOpenai();
const cloudflare = await serveCloudflare();
const [worlds, wazoo, webConsole] = await Promise.all([
  serveWorldsApi(),
  serveWazooApi(),
  serveConsole(),
]);
// Last, because Playwright waits for it.
const control = serveControl({ "worlds-api": worlds, "wazoo-api": wazoo });
console.log(`Journeys stack ready at ${urls.console}`);

async function stop() {
  control.close();
  await Promise.all([worlds.dispose(), wazoo.dispose(), webConsole.dispose()]);
  await Promise.all([
    closeCloudflare(),
    workos.close(),
    stripe.close(),
    openai.close(),
    cloudflare.close(),
  ]);
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
