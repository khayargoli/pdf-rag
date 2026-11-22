import type { RetrievedChunk } from "@/lib/retrieval/types";

export type Citation = {
  sourceId: number;
  chunkId: string;
  documentId: string;
  filename: string;
  pageStart: number;
  pageEnd: number;
  snippet: string;
};

export function citationsFromChunks(chunks: RetrievedChunk[]): Citation[] {
  return chunks.map((chunk, index) => ({
    sourceId: index + 1,
    chunkId: chunk.id,
    documentId: chunk.documentId,
    filename: chunk.filename,
    pageStart: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    snippet: chunk.content.slice(0, 280),
  }));
}
