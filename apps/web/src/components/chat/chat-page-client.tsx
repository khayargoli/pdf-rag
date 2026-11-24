"use client";

import { Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MessageBubble } from "@/components/chat/message-bubble";
import { useAlerts } from "@/components/ui/alerts";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Citation } from "@/lib/chat/citations";

// react-pdf / PDF.js must not run during SSR — it crashes the chat route in production.
const PdfViewer = dynamic(
  () => import("@/components/chat/pdf-viewer").then((mod) => mod.PdfViewer),
  {
    ssr: false,
    loading: () => (
      <aside className="fixed inset-0 z-40 flex items-center justify-center bg-white md:relative md:w-[min(36rem,75vw)] md:shrink-0 md:border-l md:border-[var(--line)]">
        <Spinner label="Opening citation…" />
      </aside>
    ),
  },
);

type Conversation = {
  id: string;
  title: string | null;
  updated_at: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
};

type DocOption = { id: string; filename: string };

export function ChatPageClient({ documents }: { documents: DocOption[] }) {
  const { confirm } = useAlerts();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showConversations, setShowConversations] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoadingConversations(true);
    try {
      const res = await fetch("/api/conversations");
      const body = await res.json().catch(() => ({}));
      if (res.ok) setConversations(body.conversations ?? []);
    } finally {
      if (!opts?.silent) setLoadingConversations(false);
    }
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/conversations/${id}/messages`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Failed to load messages");
      setMessages(
        (body.messages ?? []).map(
          (row: {
            id: string;
            role: "user" | "assistant";
            content: string;
            citations?: Citation[];
          }) => ({
            id: row.id,
            role: row.role,
            content: row.content,
            citations: (row.citations as Citation[]) ?? [],
          }),
        ),
      );
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  async function selectConversation(id: string) {
    setConversationId(id);
    setError(null);
    setActiveCitation(null);
    setShowConversations(false);
    try {
      await loadMessages(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat");
    }
  }

  function startNewChat() {
    abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
    setError(null);
    setActiveCitation(null);
  }

  async function deleteConversation(id: string, title: string | null) {
    const label = title?.trim() || "Untitled";
    const confirmed = await confirm({
      title: `Delete “${label}”?`,
      description: "This removes the conversation and its messages.",
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error ?? "Failed to delete conversation");
      }

      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        abortRef.current?.abort();
        setConversationId(null);
        setMessages([]);
        setActiveCitation(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete conversation");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleDoc(id: string) {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || streaming) return;

    setInput("");
    setError(null);
    setStreaming(true);

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAssistantId = `temp-assistant-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: "user", content: text, citations: [] },
      { id: tempAssistantId, role: "assistant", content: "", citations: [] },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          conversationId: conversationId ?? undefined,
          documentIds: selectedDocIds.length ? selectedDocIds : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Chat failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let eventName = "message";
      let streamed = "";
      let nextCitations: Citation[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n");
        buffer = chunks.pop() ?? "";

        for (const line of chunks) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          const data = JSON.parse(payload) as Record<string, unknown>;

          if (eventName === "meta") {
            if (typeof data.conversationId === "string") {
              setConversationId(data.conversationId);
            }
            nextCitations = (data.citations as Citation[]) ?? [];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, citations: nextCitations } : m,
              ),
            );
          } else if (eventName === "token") {
            streamed += String(data.text ?? "");
            const snapshot = streamed;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: snapshot } : m,
              ),
            );
          } else if (eventName === "done") {
            if (typeof data.conversationId === "string") {
              setConversationId(data.conversationId);
            }
            const finalCitations = (data.citations as Citation[]) ?? nextCitations;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                    ...m,
                    id: String(data.messageId ?? m.id),
                    content: streamed || m.content,
                    citations: finalCitations,
                  }
                  : m,
              ),
            );
            void loadConversations({ silent: true });
          } else if (eventName === "error") {
            throw new Error(String(data.error ?? "Chat failed"));
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setError("Generation stopped.");
      } else {
        setError(err instanceof Error ? err.message : "Chat failed");
        setMessages((prev) =>
          prev.filter((m) => m.id !== tempAssistantId || m.content.length > 0),
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  const docFilterLabel = useMemo(() => {
    if (selectedDocIds.length === 0) return "All documents";
    if (selectedDocIds.length === 1) {
      return documents.find((d) => d.id === selectedDocIds[0])?.filename ?? "1 document";
    }
    return `${selectedDocIds.length} documents`;
  }, [documents, selectedDocIds]);

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--line)] bg-white/80 px-3 py-2 md:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowConversations((value) => !value)}
        >
          Chats
        </Button>
        <Button type="button" variant="accent" size="sm" onClick={startNewChat}>
          New
        </Button>
        {streaming ? <Spinner className="ml-auto" label="Generating…" /> : null}
      </div>

      <aside
        className={`z-20 flex w-full shrink-0 flex-col overflow-hidden border-[var(--line)] bg-white/95 md:static md:flex md:h-full md:w-56 md:border-r ${showConversations
          ? "absolute inset-x-0 top-[3.25rem] bottom-0 border-b shadow-lg md:top-auto"
          : "hidden"
          }`}
      >
        <div className="hidden border-b border-[var(--line)] p-3 md:block">
          <Button type="button" variant="accent" className="w-full" onClick={startNewChat}>
            New chat
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {loadingConversations ? (
            <div className="px-2 py-4">
              <Spinner label="Loading chats…" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">No conversations yet.</p>
          ) : (
            conversations.map((c) => {
              const active = conversationId === c.id;
              return (
                <div
                  key={c.id}
                  className={`mb-1 flex items-stretch gap-0.5 rounded-xl ${active
                    ? "bg-[var(--ink)] text-white"
                    : "hover:bg-[var(--blueprint-soft)]"
                    }`}
                >
                  <button
                    type="button"
                    className={`min-w-0 flex-1 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${active ? "font-medium" : ""
                      }`}
                    onClick={() => void selectConversation(c.id)}
                  >
                    <span className="line-clamp-2">{c.title || "Untitled"}</span>
                  </button>
                  <button
                    type="button"
                    className={`shrink-0 rounded-xl px-2 transition-colors ${active
                      ? "text-white/70 hover:bg-white/10 hover:text-white"
                      : "text-[var(--ink-soft)] hover:bg-white/70 hover:text-[var(--danger)]"
                      }`}
                    disabled={deletingId === c.id || streaming}
                    aria-label={`Delete ${c.title || "Untitled"}`}
                    title="Delete conversation"
                    onClick={(event) => {
                      event.stopPropagation();
                      void deleteConversation(c.id, c.title);
                    }}
                  >
                    {deletingId === c.id ? (
                      <span
                        className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                        aria-hidden
                      />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-[var(--line)] bg-white/50 px-3 py-3 sm:px-4">
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="amp-brand text-2xl text-[var(--ink)]">Chat</h1>
            {streaming ? <Spinner label="Generating…" /> : null}
          </div>
          <h1 className="amp-brand text-xl text-[var(--ink)] md:hidden">Chat</h1>
          <p className="text-xs text-muted-foreground">
            Answers only from your PDFs · filter: {docFilterLabel}
          </p>
          {documents.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {documents.map((doc) => {
                const active = selectedDocIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium ${active
                      ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                      : "border-[var(--line)] bg-white text-[var(--ink-soft)]"
                      }`}
                    onClick={() => toggleDoc(doc.id)}
                  >
                    {doc.filename}
                  </button>
                );
              })}
              {selectedDocIds.length > 0 ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => setSelectedDocIds([])}
                >
                  Clear filter
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-xs text-amber-800">
              No ready documents yet — upload and ingest a PDF first.
            </p>
          )}
        </div>

        <div
          ref={messagesRef}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {loadingMessages ? (
            <div className="flex min-h-[12rem] items-center justify-center">
              <Spinner label="Loading messages…" />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-base text-[var(--ink-soft)]">
              Ask a question about your uploaded PDFs. Citations open the source page.
            </p>
          ) : (
            messages.map((message) => (
              <MessageBubble
                key={message.id}
                role={message.role}
                content={message.content}
                citations={message.citations}
                pending={
                  streaming &&
                  message.role === "assistant" &&
                  message.content.length === 0
                }
                onCitationClick={setActiveCitation}
              />
            ))
          )}
        </div>

        {error ? (
          <p className="shrink-0 px-4 text-sm text-[var(--danger)]">{error}</p>
        ) : null}

        <form
          className="shrink-0 border-t border-[var(--line)] bg-white/70 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void sendMessage();
          }}
        >
          <div className="flex gap-2">
            <textarea
              className="min-h-12 flex-1 rounded-2xl border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--blueprint)] focus:ring-2 focus:ring-[var(--blueprint)]/20"
              placeholder="Ask about your documents…"
              value={input}
              disabled={streaming}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
            />
            {streaming ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => abortRef.current?.abort()}
              >
                Stop
              </Button>
            ) : (
              <Button type="submit" variant="accent" disabled={!input.trim()}>
                Send
              </Button>
            )}
          </div>
        </form>
      </section>

      {activeCitation ? (
        <PdfViewer citation={activeCitation} onClose={() => setActiveCitation(null)} />
      ) : null}
    </div>
  );
}
