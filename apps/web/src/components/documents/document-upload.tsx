"use client";

import { useCallback, useRef, useState } from "react";
import { Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DuplicateDocumentError,
  uploadPdf,
  type UploadProgress,
} from "@/lib/documents/upload-client";

type DocumentUploadProps = {
  maxPdfMb: number;
  onUploaded: () => void;
};

export function DocumentUpload({ maxPdfMb, onUploaded }: DocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = useCallback(
    async (files: FileList | File[] | null) => {
      const file = files?.[0];
      if (!file) return;

      setBusy(true);
      setError(null);
      setMessage(null);
      setProgress({ loaded: 0, total: file.size, percent: 0 });

      try {
        await uploadPdf(file, setProgress);
        setMessage(`Queued “${file.name}” for ingestion.`);
        onUploaded();
      } catch (err) {
        if (err instanceof DuplicateDocumentError) {
          setError(
            err.existingFilename
              ? `This file was already uploaded as “${err.existingFilename}”.`
              : err.message,
          );
        } else {
          setError(err instanceof Error ? err.message : "Upload failed");
        }
      } finally {
        setBusy(false);
        setProgress(null);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [onUploaded],
  );

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--line)] bg-white/80 px-6 py-10 text-center shadow-[0_16px_40px_-32px_rgba(11,19,32,0.35)] transition-colors",
          dragging && "border-[var(--accent)] bg-[var(--blueprint-soft)]/40",
          busy && "pointer-events-none opacity-70",
        )}
      >
        <Upload className="h-8 w-8 text-[var(--blueprint)]" aria-hidden />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--ink)]">
            Drag and drop a PDF here
          </p>
          <p className="text-sm text-muted-foreground">
            Uploads go straight to storage (max {maxPdfMb} MB). Never through the
            app server.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          Choose PDF
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          disabled={busy}
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </div>

      {progress ? (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Uploading…</span>
            <span>{progress.percent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--muted)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width]"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      ) : null}

      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
