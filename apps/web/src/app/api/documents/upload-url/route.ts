import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getSignedUploadExpiresSec } from "@/lib/config/limits";
import { getStorageBucket } from "@/lib/config/upload";
import { buildStoragePath, uploadUrlRequestSchema } from "@/lib/documents/validation";
import { logger } from "@/lib/observability/logger";
import { assertUploadRateLimit, RateLimitError, rateLimitHeaders } from "@/lib/rate-limit";
import {
  assertDocumentQuota,
  assertStorageQuota,
  QuotaExceededError,
} from "@/lib/usage/quotas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const { supabase, user, errorResponse } = await requireUser();
  if (errorResponse || !user) return errorResponse!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = uploadUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    await assertUploadRateLimit(supabase, user.id);
    await assertDocumentQuota(supabase, user.id);
    await assertStorageQuota(supabase, user.id, parsed.data.sizeBytes);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json(
        { error: err.message },
        { status: 429, headers: rateLimitHeaders(err.retryAfterSec) },
      );
    }
    if (err instanceof QuotaExceededError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Quota check failed" },
      { status: 500 },
    );
  }

  const { filename, sizeBytes } = parsed.data;
  const documentId = crypto.randomUUID();
  const storagePath = buildStoragePath(user.id, documentId, filename);
  const bucket = getStorageBucket();

  const { error: insertError } = await supabase.from("documents").insert({
    id: documentId,
    user_id: user.id,
    filename: filename.trim(),
    storage_path: storagePath,
    size_bytes: sizeBytes,
    status: "uploaded",
  });

  if (insertError) {
    return NextResponse.json(
      { error: "Failed to create document record", details: insertError.message },
      { status: 500 },
    );
  }

  const expiresIn = getSignedUploadExpiresSec();
  const { data: signed, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUploadUrl(storagePath);

  if (signError || !signed) {
    await supabase.from("documents").delete().eq("id", documentId);
    return NextResponse.json(
      { error: "Failed to create signed upload URL", details: signError?.message },
      { status: 500 },
    );
  }

  logger.info("upload_url_created", {
    userId: user.id,
    documentId,
    sizeBytes,
    expiresIn,
  });

  return NextResponse.json({
    documentId,
    bucket,
    path: signed.path,
    token: signed.token,
    signedUrl: signed.signedUrl,
    expiresIn,
  });
}
