import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getStorageBucket } from "@/lib/config/upload";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { supabase, errorResponse } = await requireUser();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const { data: document, error } = await supabase
    .from("documents")
    .select("id, storage_path, filename")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!document) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const bucket = getStorageBucket();
  const { data: signed, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(document.storage_path, 60 * 10);

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Failed to create signed URL", details: signError?.message },
      { status: 500 },
    );
  }

  return NextResponse.json({
    url: signed.signedUrl,
    filename: document.filename,
  });
}
