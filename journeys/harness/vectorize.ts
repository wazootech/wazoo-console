import { type Request, Response, type WorkerOptions } from "miniflare";

interface Vector {
  id: string;
  values: number[];
  namespace?: string;
  metadata?: Record<string, unknown>;
}

interface Search {
  topK?: number;
  filter?: Record<string, unknown>;
  namespace?: string;
}

const length = (v: number[]) => Math.hypot(...v);
const cosine = (a: number[], b: number[]) =>
  a.reduce((sum, x, i) => sum + x * b[i], 0) / (length(a) * length(b));

/**
 * VectorIndex stands in for a Vectorize index, which has no local version. It
 * keeps vectors in memory and ranks them by cosine similarity. Real Vectorize
 * takes seconds to show a new vector; this doesn't.
 */
export class VectorIndex {
  private readonly vectors = new Map<string, Vector>();

  /** countOf says how many vectors a world has here. */
  countOf(world: string): number {
    const all = [...this.vectors.values()];
    return all.filter((one) => JSON.stringify(one).includes(world)).length;
  }

  /** binding is the Worker that gives `fake-vectorize` its methods. */
  binding(): WorkerOptions {
    return {
      name: "fake-vectorize",
      modules: true,
      script: `
        const plain = (key, value) =>
          ArrayBuffer.isView(value) ? Array.from(value) : value;
        export default ({ INDEX }) => {
          const call = (method) => async (...args) => {
            const body = JSON.stringify({ method, args }, plain);
            const answer = await INDEX.fetch("http://index", { method: "POST", body });
            if (!answer.ok) throw new Error(await answer.text());
            return answer.json();
          };
          return Object.fromEntries(
            ["upsert", "deleteByIds", "getByIds", "query"].map((m) => [m, call(m)]),
          );
        };
      `,
      serviceBindings: { INDEX: (request: Request) => this.answer(request) },
    };
  }

  private async answer(request: Request): Promise<Response> {
    const { method, args } = (await request.json()) as {
      method: "upsert" | "deleteByIds" | "getByIds" | "query";
      args: never[];
    };
    const run = this[method] as (...args: never[]) => unknown;
    return Response.json(run.apply(this, args));
  }

  private upsert(list: Vector[]) {
    for (const vector of list) this.vectors.set(vector.id, vector);
    return { mutationId: "journeys", count: list.length };
  }

  private deleteByIds(ids: string[]) {
    for (const id of ids) this.vectors.delete(id);
    return { mutationId: "journeys", count: ids.length };
  }

  private getByIds(ids: string[]) {
    return ids.flatMap((id) => this.vectors.get(id) ?? []);
  }

  private query(values: number[], options: Search = {}) {
    const { topK = 5, filter = {}, namespace } = options;
    const wanted = Object.entries(filter);
    const matches = [...this.vectors.values()]
      .filter((v) => namespace === undefined || v.namespace === namespace)
      .filter((v) => wanted.every(([key, want]) => v.metadata?.[key] === want))
      .map((v) => ({ ...v, score: cosine(values, v.values) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
    return { matches, count: matches.length };
  }
}

/** The index that worlds-api has for the worlds on our storage. */
export const ourVectors = new VectorIndex();
