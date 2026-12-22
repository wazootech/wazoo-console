import type { WorkerOptions } from "miniflare";

/**
 * fakeVectorize is a Worker that stands in for a Vectorize index, which has no
 * local version. It keeps vectors in memory and ranks them by cosine
 * similarity. Real Vectorize takes seconds to show a new vector; this doesn't.
 */
export const fakeVectorize: WorkerOptions = {
  name: "fake-vectorize",
  modules: true,
  script: `
    const vectors = new Map();
    const length = (v) => Math.hypot(...v);
    const cosine = (a, b) =>
      a.reduce((sum, x, i) => sum + x * b[i], 0) / (length(a) * length(b));
    const matches = (metadata = {}, filter = {}) =>
      Object.entries(filter).every(([key, want]) => metadata[key] === want);
    export default () => ({
      async upsert(list) {
        for (const vector of list) vectors.set(vector.id, vector);
        return { mutationId: "journeys", count: list.length };
      },
      async deleteByIds(ids) {
        for (const id of ids) vectors.delete(id);
        return { mutationId: "journeys", count: ids.length };
      },
      async getByIds(ids) {
        return ids.map((id) => vectors.get(id)).filter(Boolean);
      },
      async query(values, { topK = 5, filter, namespace } = {}) {
        const found = [...vectors.values()]
          .filter((v) => namespace === undefined || v.namespace === namespace)
          .filter((v) => matches(v.metadata, filter))
          .map((v) => ({ ...v, score: cosine(values, v.values) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, topK);
        return { matches: found, count: found.length };
      },
    });
  `,
};
