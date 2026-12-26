import { createHash, randomUUID } from "node:crypto";
import { Miniflare, type WorkerOptions } from "miniflare";
import { refuse } from "./refused.ts";
import { VectorIndex } from "./vectorize.ts";

export interface Database {
  uuid: string;
  name: string;
  /** Cloudflare keeps a deleted database for 7 days, so it can be restored. */
  deleted: boolean;
}

/** Script is an uploaded Worker. It answers once its address is turned on. */
export interface Script {
  main: string;
  code: string;
  compatibilityDate: string;
  bindings: Record<string, string>[];
  tags: string[];
  enabled: boolean;
}

/** Holds no code of ours: it only lets the stand-in reach a database by ID. */
const PEEK = "peek";

/**
 * Account is one person's Cloudflare account. Its uploaded Workers really run,
 * each on the D1 database it is bound to. The data stays when a Worker or a
 * database is deleted, as long as the stack runs.
 */
export class Account {
  readonly id: string;
  readonly subdomain: string;
  readonly databases: Database[] = [];
  readonly scripts = new Map<string, Script>();
  readonly indexes = new Map<string, { description: string; on: string[] }>();
  /** Only what Wazoo's setup prepared can be searched. */
  readonly vectors = new VectorIndex(() =>
    [...this.indexes.values()].flatMap(({ on }) => [...on]),
  );
  /**
   * The sign-ins that still work, with the permissions that the person gave.
   * Wazoo has to give each one up.
   */
  readonly tokens = new Map<string, string[]>();
  /** How often Wazoo called the API for this account. */
  calls = 0;
  /** How long the old code still answers after an update of a Worker. */
  slowUpdateMs = 0;
  private mf?: Miniflare;
  private shape = "";
  private last: Promise<unknown> = Promise.resolve();

  constructor(readonly name: string) {
    this.id = createHash("md5").update(name).digest("hex");
    this.subdomain = `journeys-${this.id.slice(0, 12)}`;
  }

  /** upload puts a Worker in the account, or replaces it. */
  upload(name: string, script: Script): void {
    const replace = () => void this.scripts.set(name, script);
    if (this.slowUpdateMs && this.scripts.has(name)) {
      setTimeout(replace, this.slowUpdateMs);
    } else replace();
  }

  create(name: string): Database {
    const database = { uuid: randomUUID(), name, deleted: false };
    this.databases.push(database);
    return database;
  }

  /** The databases that exist now. */
  get present() {
    return this.databases.filter((one) => !one.deleted);
  }

  /** query runs one statement in a database, also in a deleted one. */
  async query(uuid: string, sql: string, params: string[] = []) {
    const db = await (await this.running()).getD1Database(uuid, PEEK);
    return db
      .prepare(sql)
      .bind(...params)
      .all();
  }

  /** worker returns a running Worker, or null when its address is off. */
  async worker(name: string) {
    if (!this.scripts.get(name)?.enabled) return null;
    // Miniflare types this only when Cloudflare's types are installed.
    return (await this.running()).getWorker(name) as unknown as Promise<{
      fetch: Miniflare["dispatchFetch"];
    }>;
  }

  async dispose() {
    await this.mf?.dispose();
  }

  /** One change at a time, so that a request never meets a half-made one. */
  private running(): Promise<Miniflare> {
    const next = this.last.then(() => this.start());
    this.last = next.catch(() => {});
    return next;
  }

  private async start(): Promise<Miniflare> {
    const workers = [this.peek(), this.vectors.binding(), ...this.uploaded()];
    const shape = JSON.stringify(workers);
    if (this.mf && shape === this.shape) return this.mf;
    if (this.mf) await this.mf.setOptions({ workers });
    else this.mf = new Miniflare({ workers });
    await this.mf.ready;
    this.shape = shape;
    return this.mf;
  }

  private peek(): WorkerOptions {
    return {
      name: PEEK,
      modules: true,
      script: "export default { fetch: () => new Response() }",
      d1Databases: Object.fromEntries(
        this.databases.map(({ uuid }) => [uuid, uuid]),
      ),
    };
  }

  private uploaded(): WorkerOptions[] {
    return [...this.scripts].map(([name, script]) => {
      const { main, code, compatibilityDate, bindings } = script;
      const of = (type: string) => bindings.filter((b) => b.type === type);
      // A Worker loses its database when that is deleted, not when it is renamed.
      const databases = of("d1").filter((b) =>
        this.present.some(({ uuid }) => uuid === b.id),
      );
      return {
        name,
        compatibilityDate,
        // It only has to answer Wazoo.
        outboundService: refuse,
        modules: [{ type: "ESModule", path: main, contents: code }],
        bindings: Object.fromEntries(
          of("plain_text").map((b) => [b.name, b.text]),
        ),
        d1Databases: Object.fromEntries(databases.map((b) => [b.name, b.id])),
        wrappedBindings: Object.fromEntries(
          of("vectorize").map((b) => [b.name, "fake-vectorize"]),
        ),
      };
    });
  }
}
