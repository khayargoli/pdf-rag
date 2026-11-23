"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type FullscreenPdfViewerProps = {
  documentId: string;
  filename: string;
};

export function FullscreenPdfViewer({ documentId, filename }: FullscreenPdfViewerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  const viewerSrc = url ? `${url}#page=${page}` : null;

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[var(--ink)] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-3 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold sm:text-base">{filename}</p>
          <p className="text-xs text-white/55">Page {page}</p>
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
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
          <Link
            href="/documents"
            className="inline-flex h-9 items-center rounded-full border border-white/25 px-3.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Back
          </Link>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--ink)]">
            <Spinner
              className="text-white/80 [&_span:first-child]:border-white/20 [&_span:first-child]:border-t-[var(--accent)]"
              label="Loading PDF…"
            />
          </div>
        ) : null}
        {error ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <p className="text-sm text-red-300">{error}</p>
          </div>
        ) : null}
        {viewerSrc ? (
          <>
            <iframe
              key={viewerSrc}
              src={viewerSrc}
              title={filename}
              className="hidden h-full min-h-[70dvh] w-full flex-1 border-0 bg-neutral-900 md:block"
            />
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center md:hidden">
              <p className="max-w-sm text-sm text-white/75">
                Mobile browsers often block in-page PDF previews. Open the file
                in a new tab to view it fullscreen.
              </p>
              <a
                href={viewerSrc}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-white"
              >
                Open PDF
              </a>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
