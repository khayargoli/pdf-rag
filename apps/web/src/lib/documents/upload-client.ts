import { sha256Hex } from "./hash";
import { assertFileHasPdfMagic } from "./pdf-magic";

export type UploadProgress = {
  loaded: number;
  total: number;
  percent: number;
};

type UploadUrlResponse = {
  documentId: string;
  bucket: string;
  path: string;
  token: string;
  signedUrl: string;
};

type IngestSuccess = {
  documentId: string;
  jobId: string;
  status: "queued";
};

export class DuplicateDocumentError extends Error {
  existingDocumentId: string;
  existingFilename?: string;

  constructor(message: string, existingDocumentId: string, existingFilename?: string) {
    super(message);
    this.name = "DuplicateDocumentError";
    this.existingDocumentId = existingDocumentId;
    this.existingFilename = existingFilename;
  }
}

export async function uploadPdf(
  file: File,
  onProgress?: (progress: UploadProgress) => void,
): Promise<IngestSuccess> {
  if (file.type && file.type !== "application/pdf") {
    throw new Error("Only PDF files are allowed");
  }

  await assertFileHasPdfMagic(file);

  const uploadUrlRes = await fetch("/api/documents/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || "application/pdf",
      sizeBytes: file.size,
    }),
  });

  const uploadUrlBody = await uploadUrlRes.json().catch(() => ({}));
  if (!uploadUrlRes.ok) {
    throw new Error(uploadUrlBody.error ?? "Failed to start upload");
  }

  const signed = uploadUrlBody as UploadUrlResponse;

  await putToSignedUrl(signed.signedUrl, file, onProgress);

  const fileHash = await sha256Hex(file);
  const ingestRes = await fetch(`/api/documents/${signed.documentId}/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileHash }),
  });

  const ingestBody = await ingestRes.json().catch(() => ({}));
  if (ingestRes.status === 409 && ingestBody.existingDocumentId) {
    throw new DuplicateDocumentError(
      ingestBody.error ?? "This file was already uploaded.",
      ingestBody.existingDocumentId,
      ingestBody.existingFilename,
    );
  }

  if (!ingestRes.ok) {
    throw new Error(ingestBody.error ?? "Failed to queue document for ingestion");
  }

  return ingestBody as IngestSuccess;
}

function putToSignedUrl(
  signedUrl: string,
  file: File,
  onProgress?: (progress: UploadProgress) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (!onProgress || !event.lengthComputable) return;
      const percent = Math.round((event.loaded / event.total) * 100);
      onProgress({ loaded: event.loaded, total: event.total, percent });
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.({ loaded: file.size, total: file.size, percent: 100 });
        resolve();
        return;
      }
      reject(new Error(`Storage upload failed (${xhr.status})`));
    };

    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    xhr.send(file);
  });
}
