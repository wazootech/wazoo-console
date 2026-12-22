import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  data,
  importInto,
  platform,
  sessionToken,
  sparql,
} from "./support/api";
import { expect } from "./support/test";
import { test } from "./support/worlds";

declare global {
  interface Window {
    monaco: { editor: { getModels: () => { setValue(v: string): void }[] } };
  }
}

/** runInEditor puts a query in the console's SPARQL editor and runs it. */
async function runInEditor(page: Page, query: string) {
  await expect(page.locator(".monaco-editor").first()).toBeVisible();
  await page.evaluate(
    (text) => window.monaco.editor.getModels()[0].setValue(text),
    query,
  );
  await page.getByRole("button", { name: "Execute Query" }).click();
}

const EX = "PREFIX ex: <http://example.org/>";

test("text and quads imported in the console can be searched and queried", async ({
  page,
  world,
}) => {
  await page.goto(`/worlds/${world.id}/import/`);
  const run = page.getByRole("button", { name: "Execute Import" });
  await page.getByRole("button", { name: "Paste text" }).click();
  await page
    .getByRole("textbox")
    .last()
    .fill(
      '[{"subject":"urn:ada","predicate":"urn:job","object":"Lighthouse keeper"}]',
    );
  await run.click();
  await expect(page.getByText(/imported: 1 quads/)).toBeVisible();

  await page.getByRole("button", { name: "Plain text" }).click();
  await page
    .getByRole("textbox")
    .last()
    .fill("The harbour freezes in January.\nGulls nest on the pier.");
  await run.click();
  await expect(page.getByText(/2 text chunks/)).toBeVisible();

  await page.getByRole("button", { name: "Upload file" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "crew.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Grace mends the nets\nAlan paints the hull"),
  });
  await run.click();
  await expect(page.getByText(/2 text chunks/)).toBeVisible();

  await page.goto(`/worlds/${world.id}/search/`);
  const cells = page.getByRole("cell");
  for (const [query, found] of [
    ["lighthouse", "Lighthouse keeper"],
    ["harbour", "The harbour freezes in January."],
    ["nets", "Grace mends the nets"],
  ]) {
    await page.getByPlaceholder(/^e\.g\. Find references/).fill(query);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(cells.filter({ hasText: found })).toBeVisible();
    await expect(page.getByRole("row")).toHaveCount(2); // Header and the hit.
  }

  const answer = await sparql(
    world.token,
    world.id,
    "SELECT ?job { <urn:ada> <urn:job> ?job }",
  );
  expect(answer.text).toContain("Lighthouse keeper");
});

const TRIPLE = '<urn:s> <urn:p> "value"';
for (const [type, body] of [
  ["text/turtle", `${TRIPLE} .`],
  ["application/trig", `<urn:g> { ${TRIPLE} }`],
  ["application/n-triples", `${TRIPLE} .\n`],
  ["application/n-quads", `${TRIPLE} <urn:g> .\n`],
  ["text/n3", `${TRIPLE} .`],
] as const) {
  test(`the API imports ${type}`, async ({ world }) => {
    const { quads } = await importInto(world.token, world.id, type, body);
    expect(quads).toBe(1);
    const found = await sparql(
      world.token,
      world.id,
      `ASK { { ${TRIPLE} } UNION { GRAPH ?g { ${TRIPLE} } } }`,
    );
    expect(found.json()).toMatchObject({ boolean: true });
  });
}

test("the API imports application/x-ndjson as text to search", async ({
  world,
}) => {
  const lines = '{"text":"Otters sleep holding hands"}\n';
  const type = "application/x-ndjson";
  const { chunks } = await importInto(world.token, world.id, type, lines);
  expect(chunks).toBe(1);
  const found = await data(world.token, "POST", `${world.id}/search`, {
    query: "otters",
  });
  expect(found.text).toContain("Otters sleep holding hands");
});

test("the SPARQL editor writes, reads and deletes facts", async ({
  page,
  world,
}) => {
  await page.goto(`/worlds/${world.id}/sparql/`);
  await runInEditor(page, `${EX} INSERT DATA { ex:ada ex:name "Ada" }`);
  await expect(page.getByText("Update Successful")).toBeVisible();

  await runInEditor(page, `${EX} SELECT ?name { ex:ada ex:name ?name }`);
  await expect(page.getByRole("cell", { name: "Ada" })).toBeVisible();

  await runInEditor(page, `${EX} DELETE DATA { ex:ada ex:name "Ada" }`);
  await expect(page.getByText("Update Successful")).toBeVisible();
  await runInEditor(page, `${EX} ASK { ex:ada ex:name "Ada" }`);
  await expect(page.getByText("FALSE", { exact: true })).toBeVisible();

  await runInEditor(page, "SELECT nonsense");
  await expect(page.getByRole("alert").first()).toBeVisible();
});

test("SHACL checks refuse a bad write, and turning them off allows it", async ({
  page,
  world,
}) => {
  const nameless = `${EX} INSERT DATA { ex:bot a ex:Agent }`;
  const count = `${EX} ASK { ex:bot a ex:Agent }`;
  await page.goto(`/worlds/${world.id}/sparql/`);
  await expect(page.locator(".monaco-editor").first()).toBeVisible();
  await page.getByRole("button", { name: /Add a sample SHACL shape/ }).click();
  await page.getByRole("button", { name: "Execute Query" }).click();
  await expect(page.getByText("Update Successful")).toBeVisible();

  await runInEditor(page, nameless);
  await expect(page.getByText("An agent needs a name.")).toBeVisible();
  const refused = await sparql(world.token, world.id, count);
  expect(refused.json()).toMatchObject({ boolean: false });

  await page.goto(`/worlds/${world.id}/`);
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
  await page.goto(`/worlds/${world.id}/sparql/`);
  await runInEditor(page, nameless);
  await expect(page.getByText("Update Successful")).toBeVisible();
  const saved = await sparql(world.token, world.id, count);
  expect(saved.json()).toMatchObject({ boolean: true });
});

test("provenance names the token behind each change", async ({
  page,
  world,
}) => {
  await sparql(
    world.token,
    world.id,
    `INSERT DATA { <urn:ada> <urn:name> "Before" }`,
  );
  await page.goto(`/worlds/${world.id}/provenance/`);
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("button", { name: "Turn off" })).toBeVisible();
  await sparql(
    world.token,
    world.id,
    `INSERT DATA { <urn:ada> <urn:job> "Engineer" }`,
  );

  await page.getByLabel("Subject", { exact: true }).fill("urn:ada");
  await page.getByRole("button", { name: "Look up" }).click();

  const recorded = page.getByRole("row").filter({ hasText: "Engineer" });
  await expect(recorded).toContainText("Added");
  await expect(recorded).toContainText("Console");
  const earlier = page.getByRole("row").filter({ hasText: "Before" });
  await expect(earlier).toContainText("Not recorded");
});

/** download exports the world in one format and returns the file's text. */
async function download(page: Page, world: string, extension: string) {
  await page.goto(`/worlds/${world}/export/`);
  await page
    .getByRole("button")
    .filter({ has: page.getByText(extension, { exact: true }) })
    .first()
    .click();
  const waiting = page.waitForEvent("download", { timeout: 10_000 });
  await page.getByRole("button", { name: `Download ${extension}` }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toContain(world);
  expect(file.suggestedFilename().endsWith(extension)).toBe(true);
  return readFile(await file.path(), "utf8");
}

test("facts and text download in the formats that hold them", async ({
  page,
  world,
}) => {
  const fact = '<urn:s> <urn:p> "Quartz" .';
  await importInto(world.token, world.id, "text/turtle", fact);
  for (const extension of [".json", ".ttl", ".nq", ".nt"]) {
    expect(await download(page, world.id, extension)).toContain("Quartz");
  }
  await importInto(world.token, world.id, "text/plain", "Basalt columns");
  expect(await download(page, world.id, ".txt")).toContain("Basalt columns");
});

test("N-Triples, which can't hold imported text, says what to use instead", async ({
  page,
  world,
}) => {
  await importInto(world.token, world.id, "text/plain", "Basalt columns");
  await page.goto(`/worlds/${world.id}/export/`);
  await page.getByRole("button", { name: /^N-Triples/ }).click();
  await expect(page.getByText(/Use 'application\/n-quads'/)).toBeVisible();
  expect(await download(page, world.id, ".nq")).toContain("Basalt columns");
});

test("a JSON export can be imported again", async ({ world }) => {
  await importInto(world.token, world.id, "text/turtle", `${TRIPLE} .`);
  const exported = await data(world.token, "GET", `${world.id}/export`);
  expect(exported.json<{ quads: object[] }>().quads).toHaveLength(1);
  await sparql(world.token, world.id, "DELETE WHERE { ?s ?p ?o }");

  await importInto(world.token, world.id, "application/json", exported.text);
  const found = await sparql(world.token, world.id, `ASK { ${TRIPLE} }`);
  expect(found.json()).toMatchObject({ boolean: true });
});

test("a world with an embedding model is searched by meaning", async ({
  context,
  world,
}) => {
  await importInto(world.token, world.id, "text/plain", "The physician is in.");
  const search = () =>
    data(world.token, "POST", `${world.id}/search`, { query: "doctor" });
  expect((await search()).text).not.toContain("physician");

  // Embeddings have no console page yet: a person sets them up through the API.
  const saved = await platform(
    await sessionToken(context),
    "PUT",
    "/users/me/embedding-providers/openai",
    { apiKey: "journeys-made-up-provider-key" },
  );
  expect(saved.status, saved.text).toBeLessThan(300);
  const model = { embeddingModel: "openai/text-embedding-3-small" };
  const chosen = await data(world.token, "PATCH", world.id, model);
  expect(chosen.status, chosen.text).toBe(200);
  const indexed = await data(world.token, "POST", `${world.id}/reindex`);
  expect(indexed.json()).toMatchObject({ status: "completed" });

  const found = await search();
  expect(found.json()).toMatchObject({ mode: "semantic" });
  expect(found.text).toContain("The physician is in.");
});
