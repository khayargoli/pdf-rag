"use client";

import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { Button } from "@/components/ui/button";
import type { Citation } from "@/lib/chat/citations";

import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

type PdfViewerProps = {
  citation: Citation | null;
  onClose: () => void;
};

export function PdfViewer({ citation, onClose }: PdfViewerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!citation) {
      setUrl(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPage(citation.pageStart);

    void (async () => {
      try {
        const res = await fetch(`/api/documents/${citation.documentId}/file`);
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
  }, [citation]);

  if (!citation) return null;

  return (
    <aside className="flex w-full max-w-xl flex-col border-l border-neutral-200 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-neutral-200 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{citation.filename}</p>
          <p className="text-xs text-muted-foreground">
            Citation [{citation.sourceId}] · page {citation.pageStart}
            {citation.pageEnd !== citation.pageStart ? `–${citation.pageEnd}` : ""}
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <div className="border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        {citation.snippet}
      </div>

      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2 text-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Prev
        </Button>
        <span className="text-muted-foreground">
          Page {page}
          {numPages ? ` / ${numPages}` : ""}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={numPages > 0 && page >= numPages}
          onClick={() => setPage((p) => (numPages ? Math.min(numPages, p + 1) : p + 1))}
        >
          Next
        </Button>
      </div>

      <div className="flex-1 overflow-auto bg-neutral-100 p-3">
        {loading ? <p className="text-sm text-muted-foreground">Loading PDF…</p> : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {url ? (
          <Document
            file={url}
            loading={<p className="text-sm text-muted-foreground">Rendering…</p>}
            onLoadSuccess={(info) => setNumPages(info.numPages)}
            onLoadError={(err) => setError(err.message)}
          >
            <Page
              pageNumber={page}
              width={480}
              customTextRenderer={({ str }) => {
                const needle = citation.snippet.slice(0, 40).trim();
                if (needle && str.includes(needle.slice(0, 20))) {
                  return `<mark>${str}</mark>`;
                }
                return str;
              }}
            />
          </Document>
        ) : null}
      </div>
    </aside>
  );
}
