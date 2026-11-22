"use client";

import { useCallback, useEffect, useState } from "react";

import { DocumentUpload } from "@/components/documents/document-upload";
import { DocumentsTable } from "@/components/documents/documents-table";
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

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("documents")
      .select(
        "id, filename, storage_path, file_hash, page_count, status, error_message, created_at, updated_at",
      )
      .order("created_at", { ascending: false });

    if (!error && data) {
      setDocuments(data as DocumentRow[]);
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

    // Poll as a fallback if Realtime is delayed or unavailable.
    const interval = window.setInterval(() => {
      void refresh();
    }, 8_000);

    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  return (
    <main className="flex flex-1 flex-col gap-6 p-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-sm text-muted-foreground">
          Upload PDFs directly to private storage. Status updates live as the
          worker processes them.
        </p>
      </div>

      <DocumentUpload maxPdfMb={maxPdfMb} onUploaded={() => void refresh()} />

      <DocumentsTable
        documents={documents}
        onDeleted={(id) => setDocuments((prev) => prev.filter((doc) => doc.id !== id))}
      />
    </main>
  );
}
