export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type StreamAnswerArgs = {
  system: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
};

export type StreamAnswerResult = {
  textStream: AsyncIterable<string>;
  usage: Promise<{ inputTokens: number; outputTokens: number; totalTokens: number }>;
  model: string;
  provider: string;
};

export interface LLMProvider {
  readonly provider: string;
  readonly model: string;
  streamAnswer(args: StreamAnswerArgs): Promise<StreamAnswerResult>;
  completeShort(prompt: string): Promise<string>;
}
