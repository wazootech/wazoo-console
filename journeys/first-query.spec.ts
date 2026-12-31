// The guide at https://docs.wazoo.dev/worlds/first-query, followed word for
// word: its own commands run here, so nobody has to try them by hand.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { urls } from "./harness/config";
import { platform, sessionToken } from "./support/api";
import { expect, test } from "./support/test";

const GUIDE =
  "https://raw.githubusercontent.com/wazootech/docs.wazoo.dev/main/worlds/first-query.mdx";

/** guideCommands lists the guide's commands, pointed at this machine. */
async function guideCommands() {
  const response = await fetch(GUIDE);
  expect(response.status, GUIDE).toBe(200);
  const text = (await response.text()).replaceAll("\r\n", "\n");
  return [...text.matchAll(/```bash\n([\s\S]*?)```/g)]
    .map(([, command]) =>
      command
        .replaceAll("https://api.wazoo.dev", urls.api)
        .replaceAll("https://data.wazoo.dev", urls.data),
    )
    .filter((command) => !command.startsWith("export ")); // Only placeholders.
}

/**
 * run pastes one command into a shell. It tries again when worlds-api is busy,
 * because all journeys share one instance.
 */
async function run(command: string, env: Record<string, string>) {
  expect(command, "a command that leaves this machine").not.toContain(
    "wazoo.dev",
  );
  for (let attempt = 1; ; attempt++) {
    const { stdout } = await promisify(execFile)("bash", ["-c", command], {
      env: { PATH: process.env.PATH, ...env },
      timeout: 30_000,
    });
    if (attempt === 5 || !stdout.includes("SERVER_BUSY")) return stdout;
    await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
}

test("every command of the first-query guide works as written", async ({
  context,
  email,
}) => {
  expect(email).toBeTruthy(); // Signed in by the fixture.
  const commands = await guideCommands();
  // A new step in the guide needs a check here too.
  expect(commands).toHaveLength(7);
  const [list, create, mint, load, search, query, download] = commands;

  const made = await platform(
    await sessionToken(context),
    "POST",
    "/auth/api-tokens",
    { name: "guide", scope: "worlds.read worlds.write" },
  );
  const account = /wzp_[\w-]+/.exec(made.text)?.[0] ?? "";
  expect(account, "a platform token").not.toBe("");
  const env: Record<string, string> = { WAZOO_PLATFORM_TOKEN: account };

  const { world } = JSON.parse(await run(create, env));
  expect(world).toMatchObject({ displayName: "Team memory" });
  env.WORLD_ID = world.id;
  expect(await run(list, env)).toContain(world.id);

  const { token } = JSON.parse(await run(mint, env));
  expect(token.token).toMatch(/^wzw_/);
  env.WORLDS_TOKEN = token.token;

  expect(JSON.parse(await run(load, env))).toMatchObject({
    imported: { quads: 2, chunks: 0 },
  });
  expect(JSON.parse(await run(search, env))).toMatchObject({
    results: [{ subject: "https://example.org/bob", content: "Bob" }],
    mode: "keyword",
  });
  expect(await run(query, env)).toContain("Bob");
  expect(await run(download, env)).toContain("https://example.org/alice");
});
