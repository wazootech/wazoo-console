import { createEmulator, defineEmulator } from "emulate";
import { portOf, urls } from "./config.ts";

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

/** openai stands in for OpenAI's embeddings endpoint. */
const openai = defineEmulator({
  name: "openai",
  state: () => ({}),
  setup({ app }) {
    app.post("/v1/embeddings", async (c) => {
      const { input = [], model } = JSON.parse(
        (await c.req.text()) || "{}",
      ) as {
        input?: string[];
        model?: string;
      };
      return c.json({
        model,
        data: input.map((text, index) => ({ index, embedding: embed(text) })),
        usage: { prompt_tokens: 1, total_tokens: 1 },
      });
    });
  },
});

export const serveOpenai = () =>
  createEmulator({ service: openai, port: portOf(urls.openai) });
