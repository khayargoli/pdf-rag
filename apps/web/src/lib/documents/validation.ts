import { z } from "zod";

import { getMaxPdfBytes, getMaxPdfMb } from "@/lib/config/upload";

const PDF_MIME = "application/pdf";

export const uploadUrlRequestSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1, "Filename is required")
      .max(255, "Filename is too long"),
    mimeType: z.string().trim().min(1, "MIME type is required"),
    sizeBytes: z.number().int().positive("File size must be positive"),
  })
  .superRefine((value, ctx) => {
    if (!isPdfFilename(value.filename)) {
      ctx.issues.push({
        code: "custom",
        message: "Only .pdf files are allowed",
        path: ["filename"],
        input: value.filename,
      });
    }

    if (value.mimeType.toLowerCase() !== PDF_MIME) {
      ctx.issues.push({
        code: "custom",
        message: `MIME type must be ${PDF_MIME}`,
        path: ["mimeType"],
        input: value.mimeType,
      });
    }

    const maxBytes = getMaxPdfBytes();
    if (value.sizeBytes > maxBytes) {
      ctx.issues.push({
        code: "custom",
        message: `File exceeds the ${getMaxPdfMb()} MB limit`,
        path: ["sizeBytes"],
        input: value.sizeBytes,
      });
    }
  });

export type UploadUrlRequest = z.infer<typeof uploadUrlRequestSchema>;

export const ingestRequestSchema = z.object({
  fileHash: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{64}$/i, "fileHash must be a SHA-256 hex digest"),
});

export type IngestRequest = z.infer<typeof ingestRequestSchema>;

export function isPdfFilename(filename: string): boolean {
  return filename.toLowerCase().endsWith(".pdf");
}

/** Strip path segments and unsafe characters; keep a readable .pdf name. */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop()?.trim() || "document.pdf";
  const cleaned = base
    .replace(/[^\w.\- ()[\]]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 180);

  if (!cleaned) return "document.pdf";
  return isPdfFilename(cleaned) ? cleaned : `${cleaned}.pdf`;
}

export function buildStoragePath(userId: string, documentId: string, filename: string): string {
  return `${userId}/${documentId}/${sanitizeFilename(filename)}`;
}
