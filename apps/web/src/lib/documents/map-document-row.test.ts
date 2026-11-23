import { describe, expect, it } from "vitest";

import { mapDocumentRow } from "@/lib/documents/map-document-row";

describe("mapDocumentRow", () => {
  it("maps nested chunks count", () => {
    const row = mapDocumentRow({
      id: "11111111-1111-1111-1111-111111111111",
      filename: "sample.pdf",
      storage_path: "user/sample.pdf",
      file_hash: null,
      page_count: 3,
      status: "ready",
      error_message: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      chunks: [{ count: 12 }],
    });

    expect(row.chunk_count).toBe(12);
  });

  it("defaults missing chunk count to zero", () => {
    const row = mapDocumentRow({
      id: "11111111-1111-1111-1111-111111111111",
      filename: "sample.pdf",
      storage_path: "user/sample.pdf",
      file_hash: null,
      page_count: null,
      status: "uploaded",
      error_message: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    });

    expect(row.chunk_count).toBe(0);
  });
});
