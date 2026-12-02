import { MAX_RECORDS, type ProvenanceRecord } from "./provenance-api";
import { useGT } from "gt-next";

function Writer({ record }: { record: ProvenanceRecord }) {
  const gt = useGT();
  const { writerKeyId, writerName } = record;
  if (!writerKeyId) return "—";
  if (writerKeyId === "admin") return gt("Wazoo platform");
  return (
    <>
      <span className="text-zinc-200">{writerName || gt("Unnamed token")}</span>
      <span className="block font-mono text-[10px] text-zinc-400 break-all">
        {writerKeyId}
      </span>
    </>
  );
}

function Change({ record }: { record: ProvenanceRecord }) {
  const gt = useGT();
  if (!record.type) return gt("Not recorded");
  if (record.type === "remove") return gt("Removed");
  return record.replacesFactId ? gt("Replaced an earlier value") : gt("Added");
}

export function ProvenanceTable({ records }: { records: ProvenanceRecord[] }) {
  const gt = useGT();
  const cell = "p-3 border-r border-zinc-800 last:border-r-0 align-top";
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-zinc-800 rounded bg-zinc-900/30">
        <table className="w-full text-left text-xs text-zinc-300 border-collapse">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900/70 text-zinc-400 font-medium">
              <th className={cell}>{gt("Predicate")}</th>
              <th className={cell}>{gt("Object")}</th>
              <th className={cell}>{gt("Change")}</th>
              <th className={cell}>{gt("When")}</th>
              <th className={cell}>{gt("Who")}</th>
              <th className={cell}>{gt("Source")}</th>
              <th className={cell}>{gt("Graph")}</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r, i) => (
              <tr
                key={i}
                className="border-b border-zinc-800 last:border-b-0 hover:bg-zinc-900/10"
              >
                <td className={`${cell} font-mono break-all max-w-[160px]`}>
                  {r.predicate}
                </td>
                <td className={`${cell} break-words text-zinc-200`}>
                  {r.object}
                </td>
                <td className={cell}>
                  <Change record={r} />
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  {r.time ? new Date(r.time).toLocaleString() : "—"}
                </td>
                <td className={`${cell} max-w-[180px]`}>
                  <Writer record={r} />
                </td>
                <td className={`${cell} break-words`}>{r.source || "—"}</td>
                <td className={`${cell} font-mono break-all max-w-[120px]`}>
                  {r.graph || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {records.some((r) => !r.type) && (
        <p className="text-xs text-zinc-400">
          {gt(
            "“Not recorded” means the fact was written while recording was off, or was inferred from other facts.",
          )}
        </p>
      )}
      {records.length === MAX_RECORDS && (
        <p className="text-xs text-zinc-400">
          {gt(
            "Only the first {count} records are shown. Add a predicate to narrow the list.",
            { count: MAX_RECORDS },
          )}
        </p>
      )}
    </div>
  );
}
