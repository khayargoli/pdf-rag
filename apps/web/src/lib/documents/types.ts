export const DOCUMENT_STATUSES = [
  "uploaded",
  "queued",
  "processing",
  "ready",
  "failed",
] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export type DocumentRow = {
  id: string;
  filename: string;
  storage_path: string;
  file_hash: string | null;
  page_count: number | null;
  status: DocumentStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};
