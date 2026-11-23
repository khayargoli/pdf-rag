import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { citationsFromChunks, type Citation } from "@/lib/chat/citations";
import { getRetrievalConfig } from "@/lib/config/embeddings";
import { getMaxConversationMessages } from "@/lib/config/limits";
import {
  RAG_SYSTEM_PROMPT,
  REWRITE_PROMPT_PREFIX,
  buildUserPrompt,
  getLLMProvider,
} from "@/lib/llm";
import { captureException } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";
import { assertChatRateLimit, RateLimitError, rateLimitHeaders } from "@/lib/rate-limit";
import {
  normalizeSearchQuery,
  shouldRewriteFollowUp,
} from "@/lib/retrieval/query-rewrite";
import { mergeRetrievedChunks, retrieve } from "@/lib/retrieval/retrieve";
import { assertUnderDailyTokenCap } from "@/lib/usage/tokens";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  documentIds: z.array(z.string().uuid()).max(50).optional(),
});

type HistoryRow = {
  role: "user" | "assistant" | "system";
  content: string;
};

export async function POST(request: Request) {
  const startedAt = Date.now();
  const { supabase, user, errorResponse } = await requireUser();
  if (errorResponse || !user) return errorResponse!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { message, documentIds } = parsed.data;
  let conversationId = parsed.data.conversationId;

  try {
    await assertChatRateLimit(supabase, user.id);
    await assertUnderDailyTokenCap(supabase, user.id);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json(
        { error: err.message },
        { status: 429, headers: rateLimitHeaders(err.retryAfterSec) },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Token cap exceeded" },
      { status: 429 },
    );
  }

  if (!conversationId) {
    const title = message.length > 60 ? `${message.slice(0, 57)}…` : message;
    const { data: created, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, title })
      .select("id")
      .single();
    if (error || !created) {
      return NextResponse.json(
        { error: "Failed to create conversation", details: error?.message },
        { status: 500 },
      );
    }
    conversationId = created.id as string;
  } else {
    const { data: owned } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .maybeSingle();
    if (!owned) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
  }

  const historyLimit = getMaxConversationMessages();
  const { data: history } = await supabase
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(historyLimit);

  // Newest-first from the query; reverse for chronological prompt/history.
  const historyRows = ([...(history ?? [])] as HistoryRow[]).reverse();

  const { error: userInsertError } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    user_id: user.id,
    role: "user",
    content: message,
    citations: [],
  });
  if (userInsertError) {
    return NextResponse.json(
      { error: "Failed to save user message", details: userInsertError.message },
      { status: 500 },
    );
  }

  const llm = getLLMProvider();
  const retrievalConfig = getRetrievalConfig();
  const matchCount = retrievalConfig.matchCount;
  let searchQuery = message;
  let rewrittenQuery: string | null = null;

  if (historyRows.length > 0 && shouldRewriteFollowUp(message)) {
    const transcript = historyRows
      .slice(-6)
      .map((row) => `${row.role}: ${row.content}`)
      .join("\n");
    try {
      const rewritten = normalizeSearchQuery(
        await llm.completeShort(
          `${REWRITE_PROMPT_PREFIX}Chat history:\n${transcript}\n\nFollow-up: ${message}`,
        ),
        message,
      );
      if (rewritten.toLowerCase() !== message.trim().toLowerCase()) {
        rewrittenQuery = rewritten;
        searchQuery = rewritten;
      }
    } catch {
      // Keep the original user message for retrieval.
    }
  }

  const retrievalStartedAt = Date.now();
  const primaryChunks = await retrieve(searchQuery, {
    documentIds,
    matchCount,
  });
  // If we rewrote the follow-up, also search the raw question and merge so a
  // bad rewrite cannot hide chunks that the original wording would have found.
  const chunks =
    rewrittenQuery != null
      ? mergeRetrievedChunks(
          [
            primaryChunks,
            await retrieve(message, {
              documentIds,
              matchCount,
            }),
          ],
          matchCount,
        )
      : primaryChunks;
  const retrievalMs = Date.now() - retrievalStartedAt;
  const citations = citationsFromChunks(chunks);
  const chunkIds = chunks.map((c) => c.id);
  const userPrompt = buildUserPrompt({
    question: message,
    sources: citations.map((c) => ({
      index: c.sourceId,
      filename: c.filename,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      content: chunks[c.sourceId - 1]?.content ?? c.snippet,
    })),
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      send("meta", {
        conversationId,
        citations,
        provider: llm.provider,
        model: llm.model,
        searchQuery,
      });

      let fullText = "";
      const llmStartedAt = Date.now();
      try {
        const answer = await llm.streamAnswer({
          system: RAG_SYSTEM_PROMPT,
          messages: [{ role: "user", content: userPrompt }],
          signal: request.signal,
        });

        for await (const delta of answer.textStream) {
          fullText += delta;
          send("token", { text: delta });
        }

        const usage = await answer.usage;
        const llmMs = Date.now() - llmStartedAt;
        const totalMs = Date.now() - startedAt;

        logger.info("chat_complete", {
          userId: user.id,
          conversationId,
          provider: llm.provider,
          model: llm.model,
          chunkIds,
          retrievalMs,
          llmMs,
          totalMs,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          totalTokens: usage.totalTokens,
        });

        const assistantContent =
          fullText.trim() ||
          (citations.length === 0 ? "Not found in your documents." : "No response generated.");

        const { data: assistantRow, error: assistantError } = await supabase
          .from("messages")
          .insert({
            conversation_id: conversationId,
            user_id: user.id,
            role: "assistant",
            content: assistantContent,
            citations,
            token_usage: {
              provider: llm.provider,
              model: llm.model,
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              totalTokens: usage.totalTokens,
              retrievalMs,
              llmMs,
              totalMs,
              chunkIds,
            },
          })
          .select("id")
          .single();

        if (assistantError) {
          send("error", { error: assistantError.message });
        } else {
          await supabase
            .from("conversations")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", conversationId);

          send("done", {
            messageId: assistantRow.id,
            conversationId,
            citations: citations as Citation[],
            usage,
          });
        }
      } catch (err) {
        const messageText = err instanceof Error ? err.message : "Chat failed";
        await captureException(err, {
          userId: user.id,
          conversationId,
          stage: "chat_stream",
        });
        send("error", { error: messageText });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
