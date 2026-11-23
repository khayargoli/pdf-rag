"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

type DocOption = { id: string; filename: string };

type RetrieveResult = {
  id: string;
  filename: string;
  pageStart: number;
  pageEnd: number;
  sectionTitle: string | null;
  content: string;
  rrfScore: number;
  vectorRank: number | null;
  ftsRank: number | null;
};

export function RetrieveDebugClient({ documents }: { documents: DocOption[] }) {
  const [query, setQuery] = useState("");
  const [documentId, setDocumentId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<RetrieveResult[]>([]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const res = await fetch("/api/retrieve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          documentIds: documentId ? [documentId] : undefined,
          matchCount: 5,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error ?? "Retrieval failed");
      }
      setResults(body.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retrieval failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Retrieval debug</h1>
        <p className="text-sm text-muted-foreground">
          Dev-only hybrid search (vector + FTS → RRF). Shows top chunks with scores and pages.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Question</span>
          <textarea
            className="min-h-24 w-full rounded-md border border-neutral-200 px-3 py-2"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask something present in your PDFs…"
            required
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Document filter (optional)</span>
          <select
            className="w-full rounded-md border border-neutral-200 px-3 py-2"
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
          >
            <option value="">All ready documents</option>
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.filename}
              </option>
            ))}
          </select>
        </label>

        <Button type="submit" disabled={busy || !query.trim()}>
          {busy ? "Searching…" : "Retrieve"}
        </Button>
      </form>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <div className="space-y-3">
        {results.length === 0 && !busy ? (
          <p className="text-sm text-muted-foreground">No results yet.</p>
        ) : null}
        {results.map((row, index) => (
          <article
            key={row.id}
            className="space-y-2 rounded-lg border border-neutral-200 bg-white p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">
                #{index + 1} {row.filename} · p.{row.pageStart}
                {row.pageEnd !== row.pageStart ? `–${row.pageEnd}` : ""}
              </h2>
              <p className="text-xs text-muted-foreground">
                RRF {row.rrfScore.toFixed(4)}
                {row.vectorRank != null ? ` · vec #${row.vectorRank}` : ""}
                {row.ftsRank != null ? ` · fts #${row.ftsRank}` : ""}
              </p>
            </div>
            {row.sectionTitle ? (
              <p className="text-xs text-muted-foreground">Section: {row.sectionTitle}</p>
            ) : null}
            <pre className="whitespace-pre-wrap text-sm text-neutral-800">{row.content}</pre>
          </article>
        ))}
      </div>
    </main>
  );
}
