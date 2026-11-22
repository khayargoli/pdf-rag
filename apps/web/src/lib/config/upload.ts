const DEFAULT_MAX_PDF_MB = 50;
const DEFAULT_STORAGE_BUCKET = "documents";

export function getMaxPdfMb(): number {
  const raw = process.env.MAX_PDF_MB;
  if (!raw) return DEFAULT_MAX_PDF_MB;

  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("MAX_PDF_MB must be a positive number");
  }
  return value;
}

export function getMaxPdfBytes(): number {
  return getMaxPdfMb() * 1024 * 1024;
}

export function getStorageBucket(): string {
  return process.env.STORAGE_BUCKET?.trim() || DEFAULT_STORAGE_BUCKET;
}
