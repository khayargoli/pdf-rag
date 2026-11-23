import { notFound } from "next/navigation";

import { DocumentChunksClient } from "@/components/documents/document-chunks-client";
import type { ChunkRow, DocumentStatus } from "@/lib/documents/types";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function DocumentChunksPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: document, error: docError } = await supabase
    .from("documents")
    .select("id, filename, status, page_count")
    .eq("id", id)
    .maybeSingle();

  if (docError || !document) {
    notFound();
  }

  const { data: chunks, error: chunksError } = await supabase
    .from("chunks")
    .select(
      "id, document_id, page_start, page_end, section_title, content, token_count, metadata, created_at",
    )
    .eq("document_id", id)
    .order("page_start", { ascending: true })
    .order("created_at", { ascending: true });

  if (chunksError) {
    throw new Error(chunksError.message);
  }

  return (
    <DocumentChunksClient
      document={{
        id: document.id as string,
        filename: document.filename as string,
        status: document.status as DocumentStatus,
        page_count: (document.page_count as number | null) ?? null,
      }}
      chunks={(chunks ?? []) as ChunkRow[]}
    />
  );
}
