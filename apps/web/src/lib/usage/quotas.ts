import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getMaxDocumentsPerUser,
  getMaxStorageBytesPerUser,
  getMaxStorageMbPerUser,
} from "@/lib/config/limits";

export class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

export async function assertDocumentQuota(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ documentCount: number; maxDocuments: number }> {
  const maxDocuments = getMaxDocumentsPerUser();

  const { count, error } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to check document quota: ${error.message}`);
  }

  const documentCount = count ?? 0;
  if (documentCount >= maxDocuments) {
    throw new QuotaExceededError(
      `Document quota reached (${documentCount}/${maxDocuments}). Delete a document to upload more.`,
    );
  }

  return { documentCount, maxDocuments };
}

export async function assertStorageQuota(
  supabase: SupabaseClient,
  userId: string,
  incomingBytes: number,
): Promise<{ usedBytes: number; maxBytes: number }> {
  const maxBytes = getMaxStorageBytesPerUser();

  const { data, error } = await supabase
    .from("documents")
    .select("size_bytes")
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to check storage quota: ${error.message}`);
  }

  const usedBytes = (data ?? []).reduce((sum, row) => {
    const size = typeof row.size_bytes === "number" ? row.size_bytes : 0;
    return sum + size;
  }, 0);

  if (usedBytes + incomingBytes > maxBytes) {
    throw new QuotaExceededError(
      `Storage quota exceeded (${formatMb(usedBytes + incomingBytes)} / ${getMaxStorageMbPerUser()} MB). Delete documents to free space.`,
    );
  }

  return { usedBytes, maxBytes };
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}
