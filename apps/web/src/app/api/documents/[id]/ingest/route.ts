import { after, NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getStorageBucket } from "@/lib/config/upload";
import { assertStorageObjectIsPdf } from "@/lib/documents/pdf-magic";
import { ingestRequestSchema } from "@/lib/documents/validation";
import { captureException } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";
import { wakeWorker } from "@/lib/worker/wake";

export const runtime = "nodejs";
/** Allow the post-response wake to wait out a Render free-tier cold start. */
export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { supabase, user, errorResponse } = await requireUser();
  if (errorResponse || !user) return errorResponse!;

  const { id: documentId } = await context.params;
  if (!documentId) {
    return NextResponse.json({ error: "Document id is required" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ingestRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const fileHash = parsed.data.fileHash.toLowerCase();

  const { data: document, error: docError } = await supabase
    .from("documents")
    .select("id, filename, storage_path, status, file_hash")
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

  if (document.status !== "uploaded" && document.status !== "failed") {
    return NextResponse.json(
      { error: `Document cannot be queued from status '${document.status}'` },
      { status: 409 },
    );
  }

  const bucket = getStorageBucket();
  const { data: preview, error: previewError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(document.storage_path, 60);

  if (previewError || !preview?.signedUrl) {
    return NextResponse.json(
      {
        error: "Uploaded file could not be read for validation",
        details: previewError?.message,
      },
      { status: 400 },
    );
  }

  try {
    await assertStorageObjectIsPdf(preview.signedUrl);
  } catch (err) {
    await supabase.storage.from(bucket).remove([document.storage_path]);
    await supabase.from("documents").delete().eq("id", documentId);
    await captureException(err, { documentId, userId: user.id, stage: "pdf_magic" });
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Uploaded file is not a valid PDF",
      },
      { status: 400 },
    );
  }

  const { data: duplicate, error: dupError } = await supabase
    .from("documents")
    .select("id, filename, status")
    .eq("file_hash", fileHash)
    .neq("id", documentId)
    .maybeSingle();

  if (dupError) {
    return NextResponse.json(
      { error: "Failed to check for duplicates", details: dupError.message },
      { status: 500 },
    );
  }

  if (duplicate) {
    await supabase.storage.from(bucket).remove([document.storage_path]);
    await supabase.from("documents").delete().eq("id", documentId);

    return NextResponse.json(
      {
        error: "This file was already uploaded.",
        existingDocumentId: duplicate.id,
        existingFilename: duplicate.filename,
        existingStatus: duplicate.status,
      },
      { status: 409 },
    );
  }

  const { error: updateError } = await supabase
    .from("documents")
    .update({
      file_hash: fileHash,
      status: "queued",
      error_message: null,
    })
    .eq("id", documentId);

  if (updateError) {
    if (updateError.code === "23505") {
      return NextResponse.json(
        {
          error: "This file was already uploaded.",
          details: updateError.message,
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to queue document", details: updateError.message },
      { status: 500 },
    );
  }

  const { data: job, error: jobError } = await supabase
    .from("ingestion_jobs")
    .insert({
      document_id: documentId,
      user_id: user.id,
      status: "queued",
    })
    .select("id")
    .single();

  if (jobError) {
    await supabase
      .from("documents")
      .update({ status: "uploaded", file_hash: null, error_message: jobError.message })
      .eq("id", documentId);

    return NextResponse.json(
      { error: "Failed to create ingestion job", details: jobError.message },
      { status: 500 },
    );
  }

  logger.info("document_queued", {
    userId: user.id,
    documentId,
    jobId: job.id,
  });

  // Continue wake after the response so the client is not blocked on cold start.
  // Polling still picks up the job if wake fails.
  after(() => wakeWorker());

  return NextResponse.json({
    documentId,
    jobId: job.id,
    status: "queued",
  });
}
