import { createXai } from "@ai-sdk/xai";
import { generateText, streamText } from "ai";

import type { LLMProvider, StreamAnswerArgs, StreamAnswerResult } from "./types";

export function createXaiProvider(args: {
  apiKey: string;
  model: string;
  baseUrl: string;
}): LLMProvider {
  const client = createXai({
    apiKey: args.apiKey,
    baseURL: args.baseUrl,
  });
  const model = client(args.model);

  return {
    provider: "xai",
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
        provider: "xai",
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
