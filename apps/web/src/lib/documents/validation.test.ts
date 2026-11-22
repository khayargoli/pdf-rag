import { afterEach, describe, expect, it } from "vitest";

import { hasPdfMagicBytes } from "./pdf-magic";
import {
  buildStoragePath,
  ingestRequestSchema,
  sanitizeFilename,
  uploadUrlRequestSchema,
} from "./validation";

describe("uploadUrlRequestSchema", () => {
  const prev = process.env.MAX_PDF_MB;

  afterEach(() => {
    if (prev === undefined) delete process.env.MAX_PDF_MB;
    else process.env.MAX_PDF_MB = prev;
  });

  it("accepts a valid PDF upload request", () => {
    process.env.MAX_PDF_MB = "50";
    const result = uploadUrlRequestSchema.safeParse({
      filename: "report.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-PDF filenames and MIME types", () => {
    const result = uploadUrlRequestSchema.safeParse({
      filename: "notes.txt",
      mimeType: "text/plain",
      sizeBytes: 100,
    });
    expect(result.success).toBe(false);
  });

  it("rejects files over MAX_PDF_MB", () => {
    process.env.MAX_PDF_MB = "1";
    const result = uploadUrlRequestSchema.safeParse({
      filename: "big.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2 * 1024 * 1024,
    });
    expect(result.success).toBe(false);
  });
});

describe("ingestRequestSchema", () => {
  it("requires a 64-char hex SHA-256", () => {
    expect(
      ingestRequestSchema.safeParse({
        fileHash: "a".repeat(64),
      }).success,
    ).toBe(true);

    expect(
      ingestRequestSchema.safeParse({
        fileHash: "not-a-hash",
      }).success,
    ).toBe(false);
  });
});

describe("hasPdfMagicBytes", () => {
  it("accepts a %PDF header", () => {
    expect(hasPdfMagicBytes(new TextEncoder().encode("%PDF-1.7\n"))).toBe(true);
  });

  it("rejects non-PDF bytes", () => {
    expect(hasPdfMagicBytes(new TextEncoder().encode("PK\x03\x04"))).toBe(false);
    expect(hasPdfMagicBytes(new Uint8Array([0x25, 0x50]))).toBe(false);
  });
});

describe("sanitizeFilename / buildStoragePath", () => {
  it("strips path traversal and keeps a .pdf extension", () => {
    expect(sanitizeFilename("../../evil.pdf")).toBe("evil.pdf");
    expect(sanitizeFilename("My Report (final).PDF")).toBe("My Report (final).PDF");
    expect(sanitizeFilename("no-ext")).toBe("no-ext.pdf");
  });

  it("builds user-scoped storage paths", () => {
    expect(buildStoragePath("user-1", "doc-1", "a.pdf")).toBe("user-1/doc-1/a.pdf");
  });
});
