"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

type FullscreenPdfViewerProps = {
  documentId: string;
  filename: string;
};

export function FullscreenPdfViewer({ documentId, filename }: FullscreenPdfViewerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageWidth, setPageWidth] = useState(900);

  useEffect(() => {
    function updateWidth() {
      setPageWidth(Math.min(1100, Math.max(320, window.innerWidth - 64)));
    }
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const res = await fetch(`/api/documents/${documentId}/file`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "Failed to load PDF");
        if (!cancelled) setUrl(body.url as string);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load PDF");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--ink)] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold sm:text-base">{filename}</p>
          <p className="text-xs text-white/55">
            Page {page}
            {numPages ? ` / ${numPages}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-white/25 bg-transparent text-white hover:bg-white/10"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-white/25 bg-transparent text-white hover:bg-white/10"
            disabled={numPages > 0 && page >= numPages}
            onClick={() => setPage((p) => (numPages ? Math.min(numPages, p + 1) : p + 1))}
          >
            Next
          </Button>
          <Link
            href="/documents"
            className="inline-flex h-9 items-center rounded-full border border-white/25 px-3.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Back to documents
          </Link>
        </div>
      </header>

      <div className="flex flex-1 justify-center overflow-auto p-4 sm:p-6">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="text-white/80 [&_span:first-child]:border-white/20 [&_span:first-child]:border-t-[var(--accent)]" label="Loading PDF…" />
          </div>
        ) : null}
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        {url ? (
          <Document
            file={url}
            loading={
              <Spinner
                className="text-white/80 [&_span:first-child]:border-white/20 [&_span:first-child]:border-t-[var(--accent)]"
                label="Rendering…"
              />
            }
            onLoadSuccess={(info) => setNumPages(info.numPages)}
            onLoadError={(err) => setError(err.message)}
          >
            <Page
              pageNumber={page}
              width={pageWidth}
              className="overflow-hidden rounded-lg shadow-2xl"
            />
          </Document>
        ) : null}
      </div>
    </div>
  );
}
