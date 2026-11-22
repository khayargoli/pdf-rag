import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getRateLimitChatPerMinute,
  getRateLimitUploadPerMinute,
} from "@/lib/config/limits";

export class RateLimitError extends Error {
  retryAfterSec: number;

  constructor(message: string, retryAfterSec: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterSec = retryAfterSec;
  }
}

function windowStartIso(windowSec = 60): string {
  return new Date(Date.now() - windowSec * 1000).toISOString();
}

export async function assertChatRateLimit(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  const limit = getRateLimitChatPerMinute();
  const since = windowStartIso(60);

  const { count, error } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "user")
    .gte("created_at", since);

  if (error) {
    throw new Error(`Failed to check chat rate limit: ${error.message}`);
  }

  if ((count ?? 0) >= limit) {
    throw new RateLimitError(
      `Chat rate limit exceeded (${limit} messages per minute). Try again shortly.`,
      60,
    );
  }
}

export async function assertUploadRateLimit(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  const limit = getRateLimitUploadPerMinute();
  const since = windowStartIso(60);

  const { count, error } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);

  if (error) {
    throw new Error(`Failed to check upload rate limit: ${error.message}`);
  }

  if ((count ?? 0) >= limit) {
    throw new RateLimitError(
      `Upload rate limit exceeded (${limit} uploads per minute). Try again shortly.`,
      60,
    );
  }
}

export function rateLimitHeaders(retryAfterSec: number): HeadersInit {
  return {
    "Retry-After": String(retryAfterSec),
  };
}
