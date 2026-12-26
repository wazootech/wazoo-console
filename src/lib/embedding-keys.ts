import {
  deleteEmbeddingProviderCredential,
  listEmbeddingProviders,
  setEmbeddingProviderCredential,
  type Client,
  type EmbeddingCredential,
} from "@wazootech/client";
import { errorWithStatus } from "@/lib/world-identity-parse";

/** EMBEDDING_PROVIDERS are the companies whose keys Wazoo accepts. */
export const EMBEDDING_PROVIDERS = [
  { id: "openai", name: "OpenAI" },
  { id: "openrouter", name: "OpenRouter" },
] as const;

export type EmbeddingProvider = (typeof EMBEDDING_PROVIDERS)[number];

/** INVALID_KEY is the API's code for a key of the wrong form. */
export const INVALID_KEY = "INVALID_ARGUMENT";

/** NOT_ALLOWED stands for every 403: trying again does not help. */
export const NOT_ALLOWED = "NOT_ALLOWED";

/** NO_KEY is the API's code when there never was a key. */
const NO_KEY = "NOT_FOUND";

/** The API's own rule: printable ASCII without spaces. */
const KEY_PATTERN = /^[\x21-\x7e]{16,512}$/;

export type KeyResult<T> =
  | { data: T; error?: undefined; code?: undefined }
  /** `code` is the API's error code, or empty when it did not send one. */
  | { data?: undefined; error: unknown; code: string };

/** The part of a client answer that is read. The rest holds the key. */
interface ClientAnswer<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

/** settle reads an answer, and lets go of the request with its key. */
async function settle<T, R>(
  call: Promise<ClientAnswer<T>>,
  read: (data: T | undefined) => R | undefined,
): Promise<KeyResult<R>> {
  try {
    const { data, error, response } = await call;
    const result = response?.ok ? read(data) : undefined;
    if (result !== undefined) return { data: result };
    const body = error as { error?: { code?: string } } | undefined;
    return {
      error: errorWithStatus(error, response?.status),
      code: response?.status === 403 ? NOT_ALLOWED : (body?.error?.code ?? ""),
    };
  } catch {
    // The caught error is dropped, because it could quote the request.
    return { error: null, code: "" };
  }
}

/** listEmbeddingKeys reads what the API tells about the keys, never a key. */
export const listEmbeddingKeys = (client: Client) =>
  settle(listEmbeddingProviders({ client }), (data) => data?.providers);

/** saveEmbeddingKey stores a key, or replaces the one that is there. */
export async function saveEmbeddingKey(
  client: Client,
  provider: EmbeddingProvider["id"],
  apiKey: string,
): Promise<KeyResult<true>> {
  if (!KEY_PATTERN.test(apiKey)) return { error: null, code: INVALID_KEY };
  return settle(
    setEmbeddingProviderCredential({
      client,
      path: { provider },
      body: { apiKey },
    }),
    () => true as const,
  );
}

/** removeEmbeddingKey deletes the stored key. `data` is false if none was there. */
export async function removeEmbeddingKey(
  client: Client,
  provider: EmbeddingProvider["id"],
): Promise<KeyResult<boolean>> {
  const result = await settle(
    deleteEmbeddingProviderCredential({ client, path: { provider } }),
    () => true,
  );
  return result.code === NO_KEY ? { data: false } : result;
}

export type { EmbeddingCredential };
