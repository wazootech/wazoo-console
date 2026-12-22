// The other ways into a world: the CLI, both SDKs, and MCP. Each one works on
// a world that was made in the console.
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createClient, getWorld, listWorlds } from "@wazootech/client";
import {
  createClient as createWorldsClient,
  importWorld,
  searchWorld,
  sparqlWorld,
} from "@wazootech/worlds-client";
import { root, urls } from "./harness/config";
import { platform, sessionToken, sparql } from "./support/api";
import { expect } from "./support/test";
import { test } from "./support/worlds";

const ASK = `ASK { <urn:ada> <urn:job> "Lighthouse keeper" }`;
const FACT = `<urn:ada> <urn:job> "Lighthouse keeper" .`;

/** wazoo runs the published CLI and returns what it printed as JSON. */
async function wazoo(token: string, ...args: string[]) {
  const bin = join(root, "node_modules/@wazootech/cli/bin/wazoo.js");
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [bin, "--json", ...args],
    {
      env: {
        PATH: process.env.PATH,
        WAZOO_API_URL: urls.api,
        WORLDS_API_URL: urls.data,
        WAZOO_API_TOKEN: token,
      },
    },
  );
  return stdout;
}

/** platformToken creates a token the way a person does for a tool. */
async function platformToken(session: string, scope: string) {
  const body = { name: "tool", scope };
  const made = await platform(session, "POST", "/auth/api-tokens", body);
  expect(made.status, made.text).toBeLessThan(300);
  return /wzp_[\w-]+/.exec(made.text)?.[0] ?? "";
}

const EVERY_SCOPE =
  "users.read users.write worlds.read worlds.write usage.read";

test("the CLI writes, searches, queries and exports the world", async ({
  context,
  world: { id, token },
}) => {
  const account = await platformToken(
    await sessionToken(context),
    "worlds.read",
  );
  expect(await wazoo(account, "worlds", "list")).toContain(id);

  // Commands that touch a world's data take the world's own token.
  const file = test.info().outputPath("facts.ttl");
  await writeFile(file, FACT);
  await wazoo(token, "worlds", "import", id, "--file", file);
  const found = await wazoo(token, "worlds", "search", id, "-q", "lighthouse");
  expect(found).toContain("Lighthouse keeper");
  expect(await wazoo(token, "worlds", "sparql", id, "-q", ASK)).toContain(
    "true",
  );
  expect(await wazoo(token, "worlds", "export", id)).toContain("urn:job");
});

test("the SDKs read and write the world", async ({ context, world }) => {
  const account = createClient({
    baseUrl: urls.api,
    auth: await platformToken(await sessionToken(context), EVERY_SCOPE),
  });
  const listed = await listWorlds({ client: account });
  expect(listed.data?.worlds?.map(({ id }) => id)).toEqual([world.id]);
  const one = await getWorld({
    client: account,
    path: { worldId: world.id },
  });
  expect(one.data?.world?.displayName).toBe("Journey world");

  const client = createWorldsClient({
    baseUrl: urls.data,
    auth: world.token,
  });
  const path = { worldId: world.id };
  const body = { data: FACT, contentType: "text/turtle" };
  const imported = await importWorld({ client, path, body });
  expect(imported.data?.imported.quads).toBe(1);
  const search = await searchWorld({
    client,
    path,
    body: { query: "lighthouse" },
  });
  expect(search.data?.results[0].content).toBe("Lighthouse keeper");
  const asked = await sparqlWorld({ client, path, body: { query: ASK } });
  expect(asked.data).toMatchObject({ boolean: true });
});

test("an MCP client finds the world and its facts", async ({
  context,
  world,
}) => {
  await sparql(world.token, world.id, `INSERT DATA { ${FACT} }`);
  const token = await platformToken(await sessionToken(context), "worlds.read");
  const client = new Client({ name: "journeys", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${urls.api}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  const call = async (name: string, args: Record<string, unknown>) =>
    JSON.stringify(await client.callTool({ name, arguments: args }));

  expect(await call("wazoo_list_worlds", {})).toContain(world.id);
  const search = { worldId: world.id, query: "lighthouse" };
  expect(await call("wazoo_search_worlds", search)).toContain(
    "Lighthouse keeper",
  );
  const ask = { worldId: world.id, query: ASK };
  expect(await call("wazoo_sparql_query", ask)).toContain("true");
  await client.close();
});

test("MCP refuses a caller without a token", async () => {
  const response = await fetch(`${urls.api}/mcp`, {
    method: "POST",
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  expect(response.status).toBe(401);
});
