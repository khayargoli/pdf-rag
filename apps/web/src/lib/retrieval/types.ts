export type RetrievedChunk = {
  id: string;
  documentId: string;
  filename: string;
  pageStart: number;
  pageEnd: number;
  sectionTitle: string | null;
  content: string;
  tokenCount: number;
  metadata: Record<string, unknown>;
  rrfScore: number;
  vectorRank: number | null;
  ftsRank: number | null;
};

export type RetrieveOptions = {
  documentIds?: string[];
  matchCount?: number;
};
