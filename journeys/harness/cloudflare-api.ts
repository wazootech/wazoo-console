import { type Request, Response } from "miniflare";
import type { Account } from "./cloudflare-account.ts";

const ok = (result: unknown, total_count = 0) =>
  Response.json({ success: true, result, result_info: { total_count } });

const no = (status: number, code: number, message: string) =>
  Response.json({ success: false, errors: [{ code, message }] }, { status });

/** Call is one request to an account's part of the API. */
interface Call {
  account: Account;
  request: Request;
  url: URL;
  /** The path after the product. */
  path: string[];
}

type Answer = Promise<Response | null>;

async function d1({ account, request, url, path }: Call): Answer {
  const [, uuid, action] = path;
  if (request.method === "GET" && !uuid) {
    const size = Number(url.searchParams.get("per_page") ?? 100);
    const start = (Number(url.searchParams.get("page") ?? 1) - 1) * size;
    const all = account.present.map(({ uuid, name }) => ({ uuid, name }));
    return ok(all.slice(start, start + size), all.length);
  }
  if (request.method === "POST" && action === "query") {
    if (!account.present.some((one) => one.uuid === uuid)) {
      return no(404, 7404, "The database could not be found");
    }
    const { sql } = (await request.json()) as { sql: string };
    try {
      return ok([await account.query(uuid, sql)]);
    } catch (error) {
      return no(400, 7500, String(error));
    }
  }
  if (request.method === "POST" && !uuid) {
    const { name } = (await request.json()) as { name: string };
    return account.present.some((one) => one.name === name)
      ? no(400, 7502, "A database with that name already exists")
      : ok({ uuid: account.create(name).uuid, name });
  }
  return null;
}

async function vectorize({ account, request, path }: Call): Answer {
  const [, , name, part, action] = path;
  const body = (
    request.method === "POST" ? await request.json() : {}
  ) as Record<string, string>;
  if (request.method === "POST" && !name) {
    const { name: created, description } = body;
    account.indexes.set(created, { description, on: [] });
    return ok({ name: created });
  }
  const index = account.indexes.get(name);
  if (!index) return no(404, 3000, "The index was not found");
  if (!part) return ok({ name, description: index.description });
  if (action === "create") index.on.push(body.propertyName);
  return ok({
    metadataIndexes: index.on.map((propertyName) => ({ propertyName })),
  });
}

async function upload({ account, request }: Call, name: string): Answer {
  const form = await request.formData();
  const text = (part: string) => (form.get(part) as unknown as Blob).text();
  const metadata = JSON.parse(await text("metadata"));
  account.scripts.set(name, {
    main: metadata.main_module,
    code: await text(metadata.main_module),
    compatibilityDate: metadata.compatibility_date,
    bindings: metadata.bindings,
    tags: metadata.tags,
    enabled: account.scripts.get(name)?.enabled ?? false,
  });
  return ok({ id: name });
}

async function workers(call: Call): Answer {
  const { account, request, path } = call;
  const [kind, name, part] = path;
  if (kind === "subdomain") return ok({ subdomain: account.subdomain });
  if (request.method === "PUT") return upload(call, name);
  const script = account.scripts.get(name);
  if (!script) return no(404, 10007, "This Worker does not exist");
  if (request.method === "DELETE") {
    account.scripts.delete(name);
    return ok(null);
  }
  if (part === "settings") return ok({ tags: script.tags });
  if (part !== "subdomain") return null;
  script.enabled = ((await request.json()) as { enabled: boolean }).enabled;
  return ok({ enabled: script.enabled });
}

const PRODUCTS: Record<string, (call: Call) => Answer> = {
  d1,
  vectorize,
  workers,
};

/**
 * cloudflareApi answers the calls that wazoo-api makes with a person's sign-in.
 * It returns null for any other call, so that a new one can't go unnoticed.
 */
export async function cloudflareApi(
  request: Request,
  url: URL,
  account: Account | undefined,
): Answer {
  if (!account) return no(403, 10000, "Authentication error");
  const [, , , accounts, id, product, ...path] = url.pathname.split("/");
  if (accounts !== "accounts") return null;
  if (!id) return ok([{ id: account.id, name: account.name }], 1);
  if (id !== account.id) return no(403, 10000, "Authentication error");
  const answer = PRODUCTS[product];
  return answer ? answer({ account, request, url, path }) : null;
}
