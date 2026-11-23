import type { DocumentRow } from "@/lib/documents/types";

type DocumentQueryRow = Omit<DocumentRow, "chunk_count"> & {
  chunks?: { count: number }[] | null;
};

export function mapDocumentRow(row: DocumentQueryRow): DocumentRow {
  return {
    id: row.id,
    filename: row.filename,
    storage_path: row.storage_path,
    file_hash: row.file_hash,
    page_count: row.page_count,
    status: row.status,
    error_message: row.error_message,
    created_at: row.created_at,
    updated_at: row.updated_at,
    chunk_count: row.chunks?.[0]?.count ?? 0,
  };
}
