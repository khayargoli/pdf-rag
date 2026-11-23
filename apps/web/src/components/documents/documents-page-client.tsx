"use client";

import { useCallback, useEffect, useState } from "react";

import { DocumentUpload } from "@/components/documents/document-upload";
import { DocumentsTable } from "@/components/documents/documents-table";
import { Spinner } from "@/components/ui/spinner";
import { mapDocumentRow } from "@/lib/documents/map-document-row";
import { createClient } from "@/lib/supabase/client";
import type { DocumentRow } from "@/lib/documents/types";

type DocumentsPageClientProps = {
  initialDocuments: DocumentRow[];
  userId: string;
  maxPdfMb: number;
};

export function DocumentsPageClient({
  initialDocuments,
  userId,
  maxPdfMb,
}: DocumentsPageClientProps) {
  const [documents, setDocuments] = useState<DocumentRow[]>(initialDocuments);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("documents")
        .select(
          "id, filename, storage_path, file_hash, page_count, status, error_message, created_at, updated_at, chunks(count)",
        )
        .order("created_at", { ascending: false });

      if (!error && data) {
        setDocuments(data.map(mapDocumentRow));
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setDocuments(initialDocuments);
  }, [initialDocuments]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`documents-user-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "documents",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refresh();
        },
      )
      .subscribe();

    const interval = window.setInterval(() => {
      void refresh();
    }, 8_000);

    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:gap-6 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.16em] text-[var(--blueprint)] uppercase">
            Library
          </p>
          <h1 className="amp-brand text-2xl text-[var(--ink)] sm:text-3xl lg:text-4xl">Documents</h1>
          <p className="max-w-2xl text-base text-[var(--ink-soft)]">
            Upload PDFs straight to private storage. Status updates live as AskMyPDFs
            ingests them for chat.
          </p>
        </div>
        {refreshing ? <Spinner label="Refreshing…" /> : null}
      </div>

      <DocumentUpload maxPdfMb={maxPdfMb} onUploaded={() => void refresh()} />

      <DocumentsTable
        documents={documents}
        onDeleted={(id) => setDocuments((prev) => prev.filter((doc) => doc.id !== id))}
      />
    </main>
  );
}
