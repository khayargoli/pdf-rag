import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText, streamText } from "ai";

import type { LLMProvider, StreamAnswerArgs, StreamAnswerResult } from "./types";

export function createAnthropicProvider(args: {
  apiKey: string;
  model: string;
}): LLMProvider {
  const client = createAnthropic({ apiKey: args.apiKey });
  const model = client(args.model);

  return {
    provider: "anthropic",
    model: args.model,
    async streamAnswer({ system, messages, signal }: StreamAnswerArgs): Promise<StreamAnswerResult> {
      const result = streamText({
        model,
        system,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        abortSignal: signal,
      });

      return {
        textStream: result.textStream,
        provider: "anthropic",
        model: args.model,
        usage: Promise.resolve(result.usage).then((u) => ({
          inputTokens: u.inputTokens ?? 0,
          outputTokens: u.outputTokens ?? 0,
          totalTokens: (u.inputTokens ?? 0) + (u.outputTokens ?? 0),
        })),
      };
    },
    async completeShort(prompt: string): Promise<string> {
      const { text } = await generateText({
        model,
        prompt,
        maxOutputTokens: 200,
      });
      return text.trim();
    },
  };
}
