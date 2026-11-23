"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/documents/status-badge";
import type { DocumentRow } from "@/lib/documents/types";

type DocumentsTableProps = {
  documents: DocumentRow[];
  onDeleted: (id: string) => void;
};

export function DocumentsTable({ documents, onDeleted }: DocumentsTableProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(id: string, filename: string) {
    if (!window.confirm(`Delete “${filename}”? This removes the file and all chunks.`)) {
      return;
    }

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
    <div className="space-y-2">
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-[var(--line)] bg-white/90 shadow-[0_16px_40px_-34px_rgba(11,19,32,0.4)]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--line)] bg-[var(--blueprint-soft)]/50 text-xs uppercase tracking-wide text-[var(--ink-soft)]">
            <tr>
              <th className="px-4 py-3 font-semibold">Filename</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Pages</th>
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
