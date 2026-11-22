export type LlmProviderName = "xai" | "anthropic";

export function getLlmConfig() {
  const provider = (process.env.LLM_PROVIDER?.trim().toLowerCase() || "xai") as LlmProviderName;
  if (provider !== "xai" && provider !== "anthropic") {
    throw new Error(`Unsupported LLM_PROVIDER: ${provider}`);
  }

  const dailyTokenCap = Number(process.env.DAILY_TOKEN_CAP || "200000");

  if (provider === "xai") {
    const apiKey = process.env.XAI_API_KEY?.trim();
    if (!apiKey) throw new Error("XAI_API_KEY is required when LLM_PROVIDER=xai");
    return {
      provider,
      apiKey,
      model: process.env.XAI_MODEL?.trim() || "grok-2-latest",
      baseUrl: process.env.XAI_BASE_URL?.trim() || "https://api.x.ai/v1",
      dailyTokenCap: Number.isFinite(dailyTokenCap) ? dailyTokenCap : 200000,
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is required when LLM_PROVIDER=anthropic");
  return {
    provider,
    apiKey,
    model: process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-20250514",
    baseUrl: undefined as string | undefined,
    dailyTokenCap: Number.isFinite(dailyTokenCap) ? dailyTokenCap : 200000,
  };
}
