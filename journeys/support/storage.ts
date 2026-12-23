import { accountOf } from "./cloudflare";
import { call, sql } from "./control";

type Query = <T>(statement: string, ...params: string[]) => Promise<T[]>;

/** inAccount reads a database in the person's Cloudflare account. */
const inAccount =
  (email: string, uuid: string): Query =>
  (statement, ...params) =>
    call("POST", "/cloudflare-sql", {
      account: accountOf(email),
      uuid,
      sql: statement,
      params,
    });

/** What worlds-api keeps about a world wherever its content is stored. */
const RECORDS = [
  "api_keys",
  "world_embedding_state",
  "world_provenance", // Whether it is on, not the records.
  "world_usage",
  "worlds",
];

/**
 * contentTables names the tables that have rows of a world, or one of the words
 * in any column. It looks at every table there is, also ones added later.
 */
async function contentTables(query: Query, world: string, words: string[]) {
  const tables = await query<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table'
       AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
       AND name NOT GLOB 'chunks_fts_*'`, // The index behind chunks_fts.
  );
  const found: string[] = [];
  for (const { name } of tables) {
    const columns = await query<{ name: string }>(
      "SELECT name FROM pragma_table_info(?)",
      name,
    );
    const any = columns.map((one) => `ifnull(CAST("${one.name}" AS TEXT), '')`);
    const tests = words.map(() => `instr(${any.join(" || ' ' || ")}, ?) > 0`);
    const params = [...words];
    const ofWorld = columns.some((one) => one.name === "world_id");
    if (ofWorld && !RECORDS.includes(name)) {
      tests.push("world_id = ?");
      params.push(world);
    }
    if (!tests.length) continue;
    const rows = await query(
      `SELECT 1 FROM "${name}" WHERE ${tests.join(" OR ")} LIMIT 1`,
      ...params,
    );
    if (rows.length) found.push(name);
  }
  return found.sort();
}

/** Stored says where a world's content is: which tables, and how many vectors. */
interface Stored {
  tables: string[];
  vectors: number;
}

const vectors = (world: string, account?: string) =>
  call<number>("POST", "/vectors", { world, account });

/** NOTHING is what a place has of a world that is stored elsewhere. */
export const NOTHING: Stored = { tables: [], vectors: 0 };

/** storedByWazoo looks through both of our databases and our vector index. */
export async function storedByWazoo(
  world: string,
  words: string[],
): Promise<Stored> {
  const tables: string[] = [];
  for (const repo of ["worlds-api", "wazoo-api"] as const) {
    const query: Query = (statement, ...params) =>
      sql(repo, statement, ...params);
    tables.push(...(await contentTables(query, world, words)));
  }
  return { tables, vectors: await vectors(world) };
}

/** storedInCloudflare looks through the person's own database and index. */
export async function storedInCloudflare(
  email: string,
  uuid: string,
  world: string,
  words: string[],
): Promise<Stored> {
  return {
    tables: await contentTables(inAccount(email, uuid), world, words),
    vectors: await vectors(world, accountOf(email)),
  };
}
