"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Citation } from "@/lib/chat/citations";

type PdfViewerProps = {
  citation: Citation | null;
  onClose: () => void;
};

const WIDTH_STORAGE_KEY = "amp-citation-panel-width";
const DEFAULT_WIDTH = 576; // max-w-xl
const MIN_WIDTH = 320;
const MAX_WIDTH_RATIO = 0.75;

function clampWidth(width: number) {
  const max = Math.floor(window.innerWidth * MAX_WIDTH_RATIO);
  return Math.min(Math.max(width, MIN_WIDTH), Math.max(MIN_WIDTH, max));
}

function readStoredWidth() {
  if (typeof window === "undefined") return DEFAULT_WIDTH;
  const raw = window.localStorage.getItem(WIDTH_STORAGE_KEY);
  const parsed = raw ? Number(raw) : NaN;
  if (!Number.isFinite(parsed)) return DEFAULT_WIDTH;
  return clampWidth(parsed);
}

export function PdfViewer({ citation, onClose }: PdfViewerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    setWidth(readStoredWidth());
  }, []);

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

  useEffect(() => {
    function onWindowResize() {
      setWidth((current) => clampWidth(current));
    }
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, []);

  const onPointerMove = useCallback((event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    // Left-edge drag: moving left grows the panel
    setWidth(clampWidth(drag.startWidth + (drag.startX - event.clientX)));
  }, []);

  const stopResize = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setResizing(false);
    setWidth((current) => {
      const next = clampWidth(current);
      window.localStorage.setItem(WIDTH_STORAGE_KEY, String(next));
      return next;
    });
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", stopResize);
    window.removeEventListener("pointercancel", stopResize);
  }, [onPointerMove]);

  const startResize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      dragRef.current = { startX: event.clientX, startWidth: width };
      setResizing(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", stopResize);
      window.addEventListener("pointercancel", stopResize);
    },
    [onPointerMove, stopResize, width],
  );

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [onPointerMove, stopResize]);

  if (!citation) return null;

  const viewerSrc = url ? `${url}#page=${page}` : null;

  return (
    <aside
      className="fixed inset-0 z-40 flex flex-col bg-white md:relative md:w-[var(--panel-width)] md:shrink-0 md:border-l md:border-[var(--line)]"
      style={{ ["--panel-width" as string]: `${width}px` }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize citation panel"
        aria-valuenow={Math.round(width)}
        aria-valuemin={MIN_WIDTH}
        tabIndex={0}
        onPointerDown={startResize}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            setWidth((current) => {
              const next = clampWidth(current + 24);
              window.localStorage.setItem(WIDTH_STORAGE_KEY, String(next));
              return next;
            });
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            setWidth((current) => {
              const next = clampWidth(current - 24);
              window.localStorage.setItem(WIDTH_STORAGE_KEY, String(next));
              return next;
            });
          }
        }}
        className={`absolute inset-y-0 left-0 z-20 hidden w-1.5 -translate-x-1/2 cursor-col-resize touch-none md:block ${
          resizing ? "bg-[var(--blueprint)]" : "bg-transparent hover:bg-[var(--blueprint)]/50"
        }`}
      />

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
            className={`h-full min-h-[50dvh] w-full border-0 md:min-h-0 ${
              resizing ? "pointer-events-none" : ""
            }`}
          />
        ) : null}
      </div>
    </aside>
  );
}
