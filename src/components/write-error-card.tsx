import { ErrorCard } from "@/components/error-card";
import type { RefusedWriteError } from "@/lib/refused-write";
import { useGT } from "gt-next";

/** Why a write failed, with each violation when the world's SHACL shapes refused it. */
export function WriteErrorCard({
  error,
}: {
  error: string | RefusedWriteError;
}) {
  return typeof error === "string" ? (
    <ErrorCard message={error} />
  ) : (
    <RefusedWrite error={error} />
  );
}

function RefusedWrite({ error }: { error: RefusedWriteError }) {
  const gt = useGT();
  const more = error.total - error.violations.length;
  return (
    <div className="space-y-3">
      <ErrorCard
        message={gt(
          "Nothing was saved, because this breaks the world's SHACL shapes. Violations: {count}",
          { count: error.total },
        )}
      />
      <ul className="border border-zinc-800 rounded bg-zinc-900/30 divide-y divide-zinc-800 text-xs">
        {error.violations.map((v, idx) => (
          <li key={idx} className="p-3 space-y-1 break-words">
            <p className="text-zinc-200">{v.message}</p>
            <p className="font-mono text-zinc-400 break-all">
              {v.focusNode}
              {v.path && ` → ${v.path}`}
            </p>
            {v.value !== undefined && (
              <p className="font-mono text-zinc-500 break-all">
                {gt("Found: {value}", { value: v.value })}
              </p>
            )}
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="text-xs text-zinc-500">
          {gt("And {count} more", { count: more })}
        </p>
      )}
    </div>
  );
}
