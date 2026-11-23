import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getStorageBucket } from "@/lib/config/upload";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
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
  const raw = new URL(request.url).searchParams.get("raw") === "1";

  if (raw) {
    const { data: file, error: downloadError } = await supabase.storage
      .from(bucket)
      .download(document.storage_path);

    if (downloadError || !file) {
      return NextResponse.json(
        { error: "Failed to download PDF", details: downloadError?.message },
        { status: 500 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${document.filename.replace(/"/g, "")}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(document.storage_path, 60 * 30);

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
