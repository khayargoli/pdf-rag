import { notFound } from "next/navigation";

import { FullscreenPdfViewer } from "@/components/documents/fullscreen-pdf-viewer";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function DocumentViewPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: document, error } = await supabase
    .from("documents")
    .select("id, filename")
    .eq("id", id)
    .maybeSingle();

  if (error || !document) {
    notFound();
  }

  return (
    <FullscreenPdfViewer
      documentId={document.id as string}
      filename={document.filename as string}
    />
  );
}
