import { type Request, Response } from "miniflare";
import type { Account } from "./cloudflare-account.ts";
import { SCOPES } from "./cloudflare-sign-in.ts";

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
  const [version, kind, name, ...rest] = path;
  if (version !== "v2" || kind !== "indexes") return null;
  const call = [request.method, ...rest].join(" ");
  if (!name) {
    if (call !== "POST") return null;
    const made = (await request.json()) as Record<string, string>;
    account.indexes.set(made.name, { description: made.description, on: [] });
    return ok({ name: made.name });
  }
  const index = account.indexes.get(name);
  if (!index) return no(404, 3000, "The index was not found");
  switch (call) {
    case "GET":
      return ok({ name, description: index.description });
    case "GET metadata_index list": {
      const metadataIndexes = index.on.map((one) => ({ propertyName: one }));
      return ok({ metadataIndexes });
    }
    case "POST metadata_index create": {
      const body = (await request.json()) as { propertyName: string };
      index.on.push(body.propertyName);
      return ok({ mutationId: "journeys" });
    }
  }
  return null;
}

async function upload({ account, request }: Call, name: string): Answer {
  const form = await request.formData();
  const text = (part: string) => (form.get(part) as unknown as Blob).text();
  const metadata = JSON.parse(await text("metadata"));
  const script = {
    main: metadata.main_module,
    code: await text(metadata.main_module),
    compatibilityDate: metadata.compatibility_date,
    bindings: metadata.bindings,
    tags: metadata.tags,
    enabled: account.scripts.get(name)?.enabled ?? false,
  };
  if (account.slowMs && account.scripts.has(name)) {
    setTimeout(() => account.scripts.set(name, script), account.slowMs);
  } else account.scripts.set(name, script);
  return ok({ id: name });
}

async function workers(call: Call): Answer {
  const { account, request, path } = call;
  const [kind, name, ...rest] = path;
  const asked = [request.method, ...rest].join(" ");
  if (kind === "subdomain") {
    return asked === "GET" ? ok({ subdomain: account.subdomain }) : null;
  }
  if (kind !== "scripts") return null;
  if (asked === "PUT") return upload(call, name);
  const script = account.scripts.get(name);
  if (!script) return no(404, 10007, "This Worker does not exist");
  switch (asked) {
    case "DELETE":
      account.scripts.delete(name);
      return ok(null);
    case "GET settings":
      return ok({ tags: script.tags });
    case "POST subdomain":
      script.enabled = ((await request.json()) as { enabled: boolean }).enabled;
      return ok({ enabled: script.enabled });
  }
  return null;
}

const REFUSED = "Authentication error";
const PRODUCTS: Record<string, typeof d1> = { d1, vectorize, workers };

/**
 * cloudflareApi answers the calls that wazoo-api makes with a person's sign-in.
 * It returns null for any other call, so that a new one can't go unnoticed.
 */
export async function cloudflareApi(
  request: Request,
  url: URL,
  account: Account | undefined,
  allowed: string[] = [],
): Answer {
  if (!account) return no(403, 10000, REFUSED);
  account.calls++;
  const [, , , accounts, id, product, ...path] = url.pathname.split("/");
  if (accounts !== "accounts") return null;
  if (!id) return ok([{ id: account.id, name: account.name }], 1);
  if (id !== account.id) return no(403, 10000, REFUSED);
  if (!(product in PRODUCTS)) return null;
  if (!allowed.includes(SCOPES[product])) return no(403, 10000, REFUSED);
  return PRODUCTS[product]({ account, request, url, path });
}
