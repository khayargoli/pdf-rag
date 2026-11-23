"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, Layers, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAlerts } from "@/components/ui/alerts";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/documents/status-badge";
import type { DocumentRow } from "@/lib/documents/types";

type DocumentsTableProps = {
  documents: DocumentRow[];
  onDeleted: (id: string) => void;
};

export function DocumentsTable({ documents, onDeleted }: DocumentsTableProps) {
  const { confirm } = useAlerts();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(id: string, filename: string) {
    const confirmed = await confirm({
      title: `Delete “${filename}”?`,
      description: "This removes the file and all chunks.",
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error ?? "Delete failed");
      }
      onDeleted(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  }

  if (documents.length === 0) {
    return (
      <p className="rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-10 text-center text-sm text-muted-foreground">
        No documents yet. Upload a PDF to get started.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

      <div className="space-y-3 md:hidden">
        {documents.map((doc) => (
          <article
            key={doc.id}
            className="rounded-2xl border border-[var(--line)] bg-white/90 p-4 shadow-[0_12px_30px_-28px_rgba(11,19,32,0.45)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-[var(--ink)]">{doc.filename}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(doc.created_at)}</p>
              </div>
              <StatusBadge status={doc.status} />
            </div>
            {doc.error_message ? (
              <p className="mt-2 text-xs text-[var(--danger)]">{doc.error_message}</p>
            ) : null}
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {doc.page_count ? `${doc.page_count} pages` : "Pages —"}
                {" · "}
                {formatChunkCount(doc.chunk_count)}
              </p>
              <div className="flex items-center gap-1">
                <Link
                  href={`/documents/${doc.id}/view`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View
                </Link>
                <Link
                  href={`/documents/${doc.id}/chunks`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)]"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Chunks
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deletingId === doc.id}
                  onClick={() => void handleDelete(doc.id, doc.filename)}
                  aria-label={`Delete ${doc.filename}`}
                >
                  {deletingId === doc.id ? (
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--mist)] border-t-[var(--accent)]"
                      aria-hidden
                    />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-[var(--line)] bg-white/90 shadow-[0_16px_40px_-34px_rgba(11,19,32,0.4)] md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--line)] bg-[var(--blueprint-soft)]/50 text-xs uppercase tracking-wide text-[var(--ink-soft)]">
            <tr>
              <th className="px-4 py-3 font-semibold">Filename</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Pages</th>
              <th className="px-4 py-3 font-semibold">Chunks</th>
              <th className="px-4 py-3 font-semibold">Uploaded</th>
              <th className="px-4 py-3 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id} className="border-b border-[var(--line)]/70 last:border-0">
                <td className="px-4 py-3">
                  <div className="font-medium text-[var(--ink)]">{doc.filename}</div>
                  {doc.error_message ? (
                    <div className="mt-0.5 text-xs text-[var(--danger)]">{doc.error_message}</div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={doc.status} />
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {doc.page_count ?? "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {doc.chunk_count > 0 ? (
                    <Link
                      href={`/documents/${doc.id}/chunks`}
                      className="font-medium text-[var(--blueprint)] hover:underline"
                    >
                      {doc.chunk_count}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {formatDate(doc.created_at)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/documents/${doc.id}/view`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--blueprint-soft)] hover:text-[var(--ink)]"
                      aria-label={`View ${doc.filename}`}
                      title="View PDF"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/documents/${doc.id}/chunks`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--blueprint-soft)] hover:text-[var(--ink)]"
                      aria-label={`View chunks for ${doc.filename}`}
                      title="View chunks"
                    >
                      <Layers className="h-4 w-4" />
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deletingId === doc.id}
                      onClick={() => void handleDelete(doc.id, doc.filename)}
                      aria-label={`Delete ${doc.filename}`}
                    >
                      {deletingId === doc.id ? (
                        <span
                          className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--mist)] border-t-[var(--accent)]"
                          aria-hidden
                        />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {deletingId ? <Spinner label="Deleting document…" /> : null}
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatChunkCount(count: number): string {
  if (count <= 0) return "0 chunks";
  return `${count} chunk${count === 1 ? "" : "s"}`;
}
