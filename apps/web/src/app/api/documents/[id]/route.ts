import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getStorageBucket } from "@/lib/config/upload";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  const { supabase, user, errorResponse } = await requireUser();
  if (errorResponse || !user) return errorResponse!;

  const { id: documentId } = await context.params;
  if (!documentId) {
    return NextResponse.json({ error: "Document id is required" }, { status: 400 });
  }

  const { data: document, error: docError } = await supabase
    .from("documents")
    .select("id, storage_path")
    .eq("id", documentId)
    .maybeSingle();

  if (docError) {
    return NextResponse.json(
      { error: "Failed to load document", details: docError.message },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const bucket = getStorageBucket();
  const { error: storageError } = await supabase.storage
    .from(bucket)
    .remove([document.storage_path]);

  // Ignore missing objects; still remove the DB row.
  if (storageError && !/not found|does not exist/i.test(storageError.message)) {
    return NextResponse.json(
      { error: "Failed to delete file from storage", details: storageError.message },
      { status: 500 },
    );
  }

  const { error: deleteError } = await supabase.from("documents").delete().eq("id", documentId);

  if (deleteError) {
    return NextResponse.json(
      { error: "Failed to delete document", details: deleteError.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, documentId });
}
