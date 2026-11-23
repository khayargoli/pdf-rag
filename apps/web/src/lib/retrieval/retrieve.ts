import { createClient } from "@/lib/supabase/server";
import { getRetrievalConfig } from "@/lib/config/embeddings";
import { embedQuery } from "@/lib/embeddings/voyage";

import type { RetrieveOptions, RetrievedChunk } from "./types";

type MatchChunkRow = {
  id: string;
  document_id: string;
  user_id: string;
  page_start: number;
  page_end: number;
  section_title: string | null;
  content: string;
  token_count: number;
  metadata: Record<string, unknown> | null;
  filename: string;
  rrf_score: number;
  vector_rank: number | null;
  fts_rank: number | null;
};

export async function retrieve(
  query: string,
  options: RetrieveOptions = {},
): Promise<RetrievedChunk[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error("Query is required");
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new Error("Unauthorized");
  }

  const config = getRetrievalConfig();
  const wantRerank = config.rerankEnabled;
  const finalCount = options.matchCount ?? (wantRerank ? config.rerankTopK : config.matchCount);
  // Always pull at least candidateCount from each branch before RRF; never shrink
  // the pool when matchCount is small.
  const candidateCount = Math.max(config.candidateCount, finalCount);

  const embedding = await embedQuery(trimmed);

  const { data, error } = await supabase.rpc("match_chunks", {
    query_embedding: embedding,
    query_text: trimmed,
    match_user_id: userData.user.id,
    document_ids: options.documentIds?.length ? options.documentIds : null,
    // Fetch a wider fused set, then trim in app code (supports merge + fake rerank).
    match_count: candidateCount,
    candidate_count: candidateCount,
    rrf_k: 60,
  });

  if (error) {
    throw new Error(`match_chunks failed: ${error.message}`);
  }

  const rows = (data ?? []) as MatchChunkRow[];
  const mapped = rows.map(mapRow);

  // Feature-flagged "rerank": currently keeps top-K by RRF from a larger candidate set.
  // Swap in Voyage/Cohere rerank later without changing callers.
  return mapped.slice(0, finalCount);
}

/** Merge multiple retrieval lists by chunk id, keeping the best RRF score. */
export function mergeRetrievedChunks(
  lists: RetrievedChunk[][],
  limit: number,
): RetrievedChunk[] {
  const byId = new Map<string, RetrievedChunk>();
  for (const list of lists) {
    for (const chunk of list) {
      const existing = byId.get(chunk.id);
      if (!existing || chunk.rrfScore > existing.rrfScore) {
        byId.set(chunk.id, chunk);
      }
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.rrfScore - a.rrfScore || a.pageStart - b.pageStart)
    .slice(0, limit);
}

function mapRow(row: MatchChunkRow): RetrievedChunk {
  return {
    id: row.id,
    documentId: row.document_id,
    filename: row.filename,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    sectionTitle: row.section_title,
    content: row.content,
    tokenCount: row.token_count,
    metadata: row.metadata ?? {},
    rrfScore: Number(row.rrf_score),
    vectorRank: row.vector_rank,
    ftsRank: row.fts_rank,
  };
}
