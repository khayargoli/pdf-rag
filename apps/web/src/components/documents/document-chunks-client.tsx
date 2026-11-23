"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, Eye } from "lucide-react";

import { StatusBadge } from "@/components/documents/status-badge";
import type { ChunkRow, DocumentRow } from "@/lib/documents/types";
import { cn } from "@/lib/utils";

type DocumentChunksClientProps = {
  document: Pick<DocumentRow, "id" | "filename" | "status" | "page_count">;
  chunks: ChunkRow[];
};

export function DocumentChunksClient({ document, chunks }: DocumentChunksClientProps) {
  const [expandedId, setExpandedId] = useState<string | null>(chunks[0]?.id ?? null);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chunks;
    return chunks.filter((chunk) => {
      const haystack = [
        chunk.content,
        chunk.section_title ?? "",
        String(chunk.page_start),
        String(chunk.page_end),
        chunkKind(chunk),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [chunks, query]);

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:gap-6 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--blueprint)] uppercase hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Documents
          </Link>
          <h1 className="amp-brand text-2xl text-[var(--ink)] sm:text-3xl lg:text-4xl">
            Chunks
          </h1>
          <p className="max-w-2xl text-base text-[var(--ink-soft)]">
            Indexed pieces of <span className="font-medium text-[var(--ink)]">{document.filename}</span>{" "}
            used for retrieval and chat.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <StatusBadge status={document.status} />
            <span className="text-xs text-muted-foreground">
              {chunks.length} chunk{chunks.length === 1 ? "" : "s"}
              {document.page_count ? ` · ${document.page_count} pages` : ""}
            </span>
          </div>
        </div>

        <Link
          href={`/documents/${document.id}/view`}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--line)] bg-white/80 px-4 text-sm font-semibold text-[var(--ink)] hover:border-[var(--ink)]"
        >
          <Eye className="h-4 w-4" />
          View PDF
        </Link>
      </div>

      {chunks.length === 0 ? (
        <p className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-10 text-center text-sm text-muted-foreground">
          {document.status === "ready"
            ? "No chunks were stored for this document."
            : "Chunks appear here after ingestion finishes and the document is ready."}
        </p>
      ) : (
        <div className="space-y-3">
          <label className="block max-w-md space-y-1 text-sm">
            <span className="font-medium text-[var(--ink)]">Filter chunks</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search content, section, or page…"
              className="w-full rounded-xl border border-[var(--line)] bg-white/90 px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--blueprint)] focus:ring-2 focus:ring-[var(--blueprint)]/30"
            />
          </label>

          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No chunks match that filter.</p>
          ) : (
            <ul className="space-y-2">
              {filtered.map((chunk, index) => {
                const open = expandedId === chunk.id;
                const kind = chunkKind(chunk);
                return (
                  <li
                    key={chunk.id}
                    className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white/90 shadow-[0_12px_30px_-28px_rgba(11,19,32,0.45)]"
                  >
                    <button
                      type="button"
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--blueprint-soft)]/40"
                      onClick={() => setExpandedId(open ? null : chunk.id)}
                      aria-expanded={open}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold tracking-wide text-[var(--blueprint)] uppercase">
                            #{index + 1}
                          </span>
                          <span className="text-sm font-semibold text-[var(--ink)]">
                            {formatPageRange(chunk.page_start, chunk.page_end)}
                          </span>
                          {kind ? (
                            <span className="rounded-full bg-[var(--blueprint-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--blueprint)] uppercase">
                              {kind}
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-sm text-[var(--ink-soft)]">
                          {chunk.section_title?.trim() || "Untitled section"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 pt-0.5">
                        <span className="text-xs text-muted-foreground">
                          {chunk.token_count} tok
                        </span>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-[var(--ink-soft)] transition-transform",
                            open && "rotate-180",
                          )}
                        />
                      </div>
                    </button>
                    {open ? (
                      <div className="border-t border-[var(--line)]/70 px-4 py-3">
                        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--ink)]">
                          {chunk.content}
                        </pre>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </main>
  );
}

function formatPageRange(start: number, end: number): string {
  return start === end ? `p. ${start}` : `p. ${start}–${end}`;
}

function chunkKind(chunk: ChunkRow): string | null {
  const kind = chunk.metadata?.kind;
  return typeof kind === "string" && kind.trim() ? kind : null;
}
