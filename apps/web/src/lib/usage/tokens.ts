import type { SupabaseClient } from "@supabase/supabase-js";

import { getLlmConfig } from "@/lib/llm/config";

export async function getTodayTokenUsage(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from("messages")
    .select("token_usage")
    .eq("user_id", userId)
    .gte("created_at", start.toISOString());

  if (error) {
    throw new Error(`Failed to load token usage: ${error.message}`);
  }

  return (data ?? []).reduce((sum, row) => {
    const usage = row.token_usage as { totalTokens?: number } | null;
    return sum + (usage?.totalTokens ?? 0);
  }, 0);
}

export async function assertUnderDailyTokenCap(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ used: number; cap: number }> {
  const { dailyTokenCap } = getLlmConfig();
  const used = await getTodayTokenUsage(supabase, userId);
  if (used >= dailyTokenCap) {
    throw new Error(
      `Daily token cap reached (${used}/${dailyTokenCap}). Try again tomorrow.`,
    );
  }
  return { used, cap: dailyTokenCap };
}
