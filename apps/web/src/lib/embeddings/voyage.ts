import { getEmbeddingConfig } from "@/lib/config/embeddings";

type VoyageEmbeddingResponse = {
  data: Array<{ embedding: number[]; index: number }>;
};

export async function embedQuery(text: string): Promise<number[]> {
  const { apiKey, model, dimensions, baseUrl } = getEmbeddingConfig();

  const response = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: [text],
      model,
      input_type: "query",
      output_dimension: dimensions,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Voyage embed failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const json = (await response.json()) as VoyageEmbeddingResponse;
  const sorted = [...(json.data ?? [])].sort((a, b) => a.index - b.index);
  const embedding = sorted[0]?.embedding;
  if (!embedding || embedding.length !== dimensions) {
    throw new Error(
      `Unexpected embedding shape (got ${embedding?.length ?? 0}, expected ${dimensions})`,
    );
  }
  return embedding;
}
