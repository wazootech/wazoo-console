import { createClient } from "@wazootech/client";
import { expect, it, vi } from "vitest";
import {
  INVALID_KEY,
  listEmbeddingKeys,
  NOT_ALLOWED,
  removeEmbeddingKey,
  saveEmbeddingKey,
} from "./embedding-keys";

const KEY = "unit-made-up-provider-key";

/** api is a client whose calls all get this answer. */
function api(answer: () => Promise<Response>) {
  const sent = vi.fn((request: Request) => {
    void request;
    return answer();
  });
  const client = createClient({
    baseUrl: "https://console.test",
    throwOnError: false,
    fetch: sent as unknown as typeof fetch,
  });
  return { client, sent };
}

const refusal = (status: number, code: string) => async () =>
  Response.json({ error: { code, message: `About ${KEY}` } }, { status });

it("sends the key in the body, and returns nothing of it", async () => {
  const { client, sent } = api(async () =>
    Response.json({ provider: "openai", status: "active" }),
  );
  expect(await saveEmbeddingKey(client, "openai", KEY)).toEqual({ data: true });
  const [request] = sent.mock.calls[0];
  expect(request.method).toBe("PUT");
  expect(request.url).toBe(
    "https://console.test/v1/users/me/embedding-providers/openai",
  );
  expect(await request.json()).toEqual({ apiKey: KEY });
});

it.each([
  ["too short", "x".repeat(15)],
  ["too long", "x".repeat(513)],
  ["with a space", "made-up provider key"],
  ["with a letter outside ASCII", "made-up-provider-kéy"],
])("does not send a key %s", async (_name, key) => {
  const { client, sent } = api(async () => Response.json({}));
  const result = await saveEmbeddingKey(client, "openai", key);
  expect(result.code).toBe(INVALID_KEY);
  expect(sent).not.toHaveBeenCalled();
});

it.each([16, 512])("sends a key of %i characters", async (length) => {
  const { client, sent } = api(async () => Response.json({}));
  await saveEmbeddingKey(client, "openai", "x".repeat(length));
  expect(sent).toHaveBeenCalledOnce();
});

it("returns the code of a refusal, with its status", async () => {
  const { client } = api(refusal(503, "EMBEDDINGS_NOT_CONFIGURED"));
  expect(await saveEmbeddingKey(client, "openai", KEY)).toMatchObject({
    code: "EMBEDDINGS_NOT_CONFIGURED",
    error: { status: 503 },
  });
});

it("reports a lost connection without quoting it", async () => {
  const { client } = api(() => Promise.reject(new Error(`Lost: ${KEY}`)));
  const result = await saveEmbeddingKey(client, "openai", KEY);
  expect(result.code).toBe("");
});

it("takes an empty answer to a removal as success", async () => {
  const { client, sent } = api(async () => new Response(null, { status: 204 }));
  const result = await removeEmbeddingKey(client, "openrouter");
  expect(result).toEqual({ data: true });
  const [request] = sent.mock.calls[0];
  expect(request.method).toBe("DELETE");
  expect(request.url).toMatch(/\/embedding-providers\/openrouter$/);
});

it("does not take a list without providers as no keys", async () => {
  const { client } = api(async () => Response.json({}));
  expect((await listEmbeddingKeys(client)).data).toBeUndefined();
});

it.each(["FORBIDDEN", ""])("gives every 403 one code: %s", async (code) => {
  const { client } = api(refusal(403, code));
  expect((await listEmbeddingKeys(client)).code).toBe(NOT_ALLOWED);
});

it("tells a key that was not there from a removed one", async () => {
  const { client } = api(refusal(404, "NOT_FOUND"));
  const result = await removeEmbeddingKey(client, "openai");
  expect(result).toEqual({ data: false });
});
