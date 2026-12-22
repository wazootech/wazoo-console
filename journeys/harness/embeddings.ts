import { Response } from "miniflare";

const WIDTH = 1536;

/** Words with the same meaning share a direction, whatever their spelling. */
const MEANINGS = [
  ["car", "automobile", "vehicle"],
  ["doctor", "physician", "medic"],
  ["money", "invoice", "payment"],
];

function embed(text: string): number[] {
  const vector = new Array<number>(WIDTH).fill(0);
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  MEANINGS.forEach((group, axis) => {
    if (words.some((word) => group.includes(word))) vector[axis] = 1;
  });
  if (!vector.includes(1)) vector[WIDTH - 1] = 1;
  return vector;
}

/** fakeEmbeddings stands in for OpenAI's embeddings endpoint. */
export function fakeEmbeddings(_url: URL, _method: string, body: string) {
  const { input = [], model } = JSON.parse(body || "{}") as {
    input?: string[];
    model?: string;
  };
  return Response.json({
    model,
    data: input.map((text, index) => ({ index, embedding: embed(text) })),
    usage: { prompt_tokens: 1, total_tokens: 1 },
  });
}
