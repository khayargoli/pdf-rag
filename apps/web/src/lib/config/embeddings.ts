export function getEmbeddingConfig() {
  const apiKey = process.env.EMBEDDING_API_KEY?.trim();
  const model = process.env.EMBEDDING_MODEL?.trim() || "voyage-4";
  const dimensions = Number(process.env.EMBEDDING_DIMENSIONS || "1024");
  const baseUrl =
    process.env.EMBEDDING_BASE_URL?.trim() || "https://api.voyageai.com/v1";

  if (!apiKey) {
    throw new Error("EMBEDDING_API_KEY is required for retrieval");
  }
  if (!Number.isFinite(dimensions) || dimensions <= 0) {
    throw new Error("EMBEDDING_DIMENSIONS must be a positive number");
  }

  return { apiKey, model, dimensions, baseUrl: baseUrl.replace(/\/$/, "") };
}

export function getRetrievalConfig() {
  const matchCount = Number(process.env.RETRIEVAL_MATCH_COUNT || "12");
  const candidateCount = Number(process.env.RETRIEVAL_CANDIDATE_COUNT || "50");
  const rerankEnabled = (process.env.RERANK_ENABLED || "false").toLowerCase() === "true";
  const rerankTopK = Number(process.env.RERANK_TOP_K || "12");

  return {
    matchCount: Number.isFinite(matchCount) && matchCount > 0 ? matchCount : 12,
    candidateCount:
      Number.isFinite(candidateCount) && candidateCount > 0 ? candidateCount : 50,
    rerankEnabled,
    rerankTopK: Number.isFinite(rerankTopK) && rerankTopK > 0 ? rerankTopK : 12,
  };
}
