import { DocumentsPageClient } from "@/components/documents/documents-page-client";
import { getMaxPdfMb } from "@/lib/config/upload";
import { mapDocumentRow } from "@/lib/documents/map-document-row";
import { createClient } from "@/lib/supabase/server";

export default async function DocumentsPage() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;

  if (!userId) {
    return null;
  }

  const { data } = await supabase
    .from("documents")
    .select(
      "id, filename, storage_path, file_hash, page_count, status, error_message, created_at, updated_at, chunks(count)",
    )
    .order("created_at", { ascending: false });

  return (
    <DocumentsPageClient
      initialDocuments={(data ?? []).map(mapDocumentRow)}
      userId={userId}
      maxPdfMb={getMaxPdfMb()}
    />
  );
}
