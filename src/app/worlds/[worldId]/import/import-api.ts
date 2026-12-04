import { writeError } from "@/lib/refused-write";
import { getWorldsApiUrl } from "@/lib/utils";

export async function postImport(
  worldId: string,
  token: string,
  payload: string,
  payloadType: string,
): Promise<{ quads: number; chunks: number }> {
  const endpoint = `${getWorldsApiUrl()}/worlds/${encodeURIComponent(worldId)}/import`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      data: payload,
      contentType: payloadType,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw writeError(
      data.error?.message || "Failed to import graph data",
      data.error,
    );
  }
  return {
    quads: data.imported?.quads || 0,
    chunks: data.imported?.chunks || 0,
  };
}
