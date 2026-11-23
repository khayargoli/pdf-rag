"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Citation } from "@/lib/chat/citations";

type PdfViewerProps = {
  citation: Citation | null;
  onClose: () => void;
};

export function PdfViewer({ citation, onClose }: PdfViewerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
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

  const viewerSrc = url ? `${url}#page=${page}` : null;

  return (
    <aside className="fixed inset-0 z-40 flex flex-col bg-white md:static md:max-w-xl md:border-l md:border-[var(--line)]">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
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

      <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-2 text-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Prev
        </Button>
        <span className="text-muted-foreground">Page {page}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>

      <div className="relative min-h-0 flex-1 bg-neutral-100">
        {loading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80">
            <Spinner label="Loading PDF…" />
          </div>
        ) : null}
        {error ? <p className="p-4 text-sm text-red-700">{error}</p> : null}
        {viewerSrc ? (
          <iframe
            key={viewerSrc}
            src={viewerSrc}
            title={citation.filename}
            className="h-full min-h-[50dvh] w-full border-0 md:min-h-0"
          />
        ) : null}
      </div>
    </aside>
  );
}
