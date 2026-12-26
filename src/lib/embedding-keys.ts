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
      code: body?.error?.code ?? "",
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

/** removeEmbeddingKey deletes the stored key. */
export const removeEmbeddingKey = (
  client: Client,
  provider: EmbeddingProvider["id"],
) =>
  settle(
    deleteEmbeddingProviderCredential({ client, path: { provider } }),
    () => true as const,
  );

export type { EmbeddingCredential };
