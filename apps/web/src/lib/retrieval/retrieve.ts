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
  const candidateCount = wantRerank
    ? Math.max(config.candidateCount, finalCount)
    : Math.max(finalCount, Math.min(config.candidateCount, finalCount * 3));

  const embedding = await embedQuery(trimmed);

  const { data, error } = await supabase.rpc("match_chunks", {
    query_embedding: embedding,
    query_text: trimmed,
    match_user_id: userData.user.id,
    document_ids: options.documentIds?.length ? options.documentIds : null,
    match_count: wantRerank ? candidateCount : finalCount,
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
  if (wantRerank) {
    return mapped.slice(0, finalCount);
  }
  return mapped;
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
