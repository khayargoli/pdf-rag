import { createAnthropicProvider } from "./anthropic";
import { getLlmConfig } from "./config";
import { createXaiProvider } from "./xai";
import type { LLMProvider } from "./types";

export type { ChatMessage, LLMProvider, StreamAnswerResult } from "./types";
export {
  RAG_SYSTEM_PROMPT,
  REWRITE_PROMPT_PREFIX,
  buildUserPrompt,
} from "./system-prompt";
export { getLlmConfig } from "./config";

export function getLLMProvider(): LLMProvider {
  const config = getLlmConfig();
  if (config.provider === "anthropic") {
    return createAnthropicProvider({
      apiKey: config.apiKey,
      model: config.model,
    });
  }
  return createXaiProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
  });
}
