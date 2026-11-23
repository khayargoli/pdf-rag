"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Citation } from "@/lib/chat/citations";

import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

type PdfViewerProps = {
  citation: Citation | null;
  onClose: () => void;
};

const WIDTH_STORAGE_KEY = "amp-citation-panel-width";
const DEFAULT_WIDTH = 576;
const MIN_WIDTH = 320;
const MAX_WIDTH_RATIO = 0.75;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.15;
const DEFAULT_ZOOM = 1;

function clampWidth(width: number) {
  const max = Math.floor(window.innerWidth * MAX_WIDTH_RATIO);
  return Math.min(Math.max(width, MIN_WIDTH), Math.max(MIN_WIDTH, max));
}

function clampZoom(zoom: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));
}

function readStoredWidth() {
  if (typeof window === "undefined") return DEFAULT_WIDTH;
  const raw = window.localStorage.getItem(WIDTH_STORAGE_KEY);
  const parsed = raw ? Number(raw) : NaN;
  if (!Number.isFinite(parsed)) return DEFAULT_WIDTH;
  return clampWidth(parsed);
}

export function PdfViewer({ citation, onClose }: PdfViewerProps) {
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const [pageWidth, setPageWidth] = useState(480);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWidth(readStoredWidth());
  }, []);

  useEffect(() => {
    if (!citation) {
      setPdfData(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    setError(null);
    setLoading(true);
    setPdfData(null);
    setPage(citation.pageStart);
    setPageCount(null);
    setZoom(DEFAULT_ZOOM);

    void (async () => {
      try {
        const res = await fetch(`/api/documents/${citation.documentId}/file?raw=1`, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            typeof body.error === "string" ? body.error : `Failed to load PDF (${res.status})`,
          );
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;
        setPdfData(new Uint8Array(buffer));
      } catch (err) {
        if (cancelled || (err as Error).name === "AbortError") return;
        setLoading(false);
        setError(err instanceof Error ? err.message : "Failed to load PDF");
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [citation]);

  useEffect(() => {
    function measure() {
      const el = stageRef.current;
      if (!el) return;
      setPageWidth(Math.max(240, el.clientWidth - 32));
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [width, citation, pdfData]);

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

  const fileSource = useMemo(() => {
    if (!pdfData) return null;
    // Clone so the PDF.js worker can transfer the buffer without emptying state.
    return { data: pdfData.slice() };
  }, [pdfData]);

  if (!citation) return null;

  const renderedWidth = Math.floor(pageWidth * zoom);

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

      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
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

      <div className="shrink-0 border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        {citation.snippet}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </Button>
          <span className="min-w-[5.5rem] text-center text-xs text-muted-foreground">
            Page {page}
            {pageCount ? ` / ${pageCount}` : ""}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || (pageCount != null && page >= pageCount)}
            onClick={() =>
              setPage((p) => (pageCount != null ? Math.min(pageCount, p + 1) : p + 1))
            }
          >
            Next
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="min-w-[3.25rem] text-center text-xs tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Reset zoom"
            onClick={() => setZoom(DEFAULT_ZOOM)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`relative min-h-0 flex-1 overflow-auto bg-[var(--paper)] ${
          resizing ? "pointer-events-none" : ""
        }`}
      >
        {loading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
            <Spinner label="Loading page…" />
          </div>
        ) : null}
        {error ? <p className="p-4 text-sm text-[var(--danger)]">{error}</p> : null}
        {fileSource ? (
          <div className="flex justify-center p-4">
            <Document
              key={citation.documentId}
              file={fileSource}
              loading={null}
              onLoadSuccess={(pdf) => {
                setPageCount(pdf.numPages);
                setError(null);
                setPage((current) => Math.min(Math.max(1, current), pdf.numPages));
              }}
              onLoadError={(err) => {
                setLoading(false);
                setError(err.message || "Failed to open PDF");
              }}
              className="shadow-[0_18px_40px_-28px_rgba(11,19,32,0.55)]"
            >
              <Page
                pageNumber={page}
                width={renderedWidth}
                renderAnnotationLayer={false}
                renderTextLayer={false}
                loading={null}
                className="overflow-hidden rounded-sm bg-white"
                onRenderSuccess={() => setLoading(false)}
                onRenderError={(err) => {
                  setLoading(false);
                  setError(err.message || "Failed to render page");
                }}
              />
            </Document>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
