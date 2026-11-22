/** PDF files begin with the ASCII magic `%PDF`. */
export const PDF_MAGIC = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF

export function hasPdfMagicBytes(bytes: ArrayBuffer | Uint8Array): boolean {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view.byteLength < PDF_MAGIC.length) return false;
  return PDF_MAGIC.every((b, i) => view[i] === b);
}

export async function assertFileHasPdfMagic(file: Blob): Promise<void> {
  const header = await file.slice(0, PDF_MAGIC.length).arrayBuffer();
  if (!hasPdfMagicBytes(header)) {
    throw new Error("File is not a valid PDF (missing %PDF header)");
  }
}

/**
 * Fetch the first few bytes of an object via a signed URL + Range request.
 * Falls back to a small full download if the host ignores Range.
 */
export async function assertStorageObjectIsPdf(
  signedUrl: string,
): Promise<void> {
  const res = await fetch(signedUrl, {
    headers: { Range: `bytes=0-${PDF_MAGIC.length - 1}` },
  });

  if (!res.ok && res.status !== 206) {
    throw new Error(`Failed to validate uploaded file (${res.status})`);
  }

  const header = new Uint8Array(await res.arrayBuffer());
  if (!hasPdfMagicBytes(header)) {
    throw new Error("Uploaded file is not a valid PDF (missing %PDF header)");
  }
}
