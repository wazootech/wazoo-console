/**
 * Translate a usage metric name from the platform API with a literal gt call
 * per known name, so the gt-next static extractor can harvest each string at
 * build time. Unknown metrics fall back to the raw name.
 */
export function translateMetricName(
  gt: (s: string) => string,
  metric: string,
): string {
  switch (metric) {
    case "REQUESTS":
      return gt("Requests");
    case "SPARQL_RUNS":
      return gt("SPARQL runs");
    case "QUADS_IMPORTED":
      return gt("Quads imported");
    case "QUADS_EXPORTED":
      return gt("Quads exported");
    case "MAX_WORLDS":
      return gt("Active worlds");
    default:
      return metric;
  }
}
