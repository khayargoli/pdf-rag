"use client";

import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { Citation } from "@/lib/chat/citations";
import { cn } from "@/lib/utils";

type MessageBubbleProps = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  pending?: boolean;
  onCitationClick?: (citation: Citation) => void;
};

export function MessageBubble({
  role,
  content,
  citations = [],
  pending = false,
  onCitationClick,
}: MessageBubbleProps) {
  const citationMap = new Map(citations.map((c) => [c.sourceId, c]));

  return (
    <div className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] space-y-2 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
          role === "user"
            ? "bg-[var(--ink)] text-white"
            : "border border-[var(--line)] bg-white text-[var(--ink)] shadow-sm",
        )}
      >
        {role === "assistant" && pending && !content ? (
          <div
            role="status"
            aria-live="polite"
            aria-label="Generating reply"
            className="flex min-w-[7.5rem] items-center gap-2.5 text-[var(--ink-soft)]"
          >
            <span
              className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[var(--mist)] border-t-[var(--blueprint)]"
              aria-hidden
            />
            <span className="text-sm">Thinking</span>
            <span className="inline-flex items-end gap-1 pb-0.5" aria-hidden>
              <TypingDot delay="0ms" />
              <TypingDot delay="160ms" />
              <TypingDot delay="320ms" />
            </span>
          </div>
        ) : role === "assistant" ? (
          <div className="chat-md break-words">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => (
                  <p className="mb-2 last:mb-0">
                    {injectCitations(children, citationMap, onCitationClick)}
                  </p>
                ),
                li: ({ children }) => (
                  <li>{injectCitations(children, citationMap, onCitationClick)}</li>
                ),
                strong: ({ children }) => (
                  <strong className="font-semibold text-[var(--ink)]">
                    {injectCitations(children, citationMap, onCitationClick)}
                  </strong>
                ),
                em: ({ children }) => (
                  <em>{injectCitations(children, citationMap, onCitationClick)}</em>
                ),
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[var(--blueprint)] underline underline-offset-2"
                  >
                    {injectCitations(children, citationMap, onCitationClick)}
                  </a>
                ),
                ul: ({ children }) => (
                  <ul className="mb-2 list-disc space-y-1 pl-4 last:mb-0">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="mb-2 list-decimal space-y-1 pl-4 last:mb-0">{children}</ol>
                ),
                code: ({ children, className }) => {
                  const isBlock = Boolean(className);
                  if (isBlock) {
                    return <code className={className}>{children}</code>;
                  }
                  return (
                    <code className="rounded bg-[var(--blueprint-soft)] px-1 py-0.5 text-[0.9em]">
                      {children}
                    </code>
                  );
                },
                pre: ({ children }) => (
                  <pre className="mb-2 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--panel)] p-2 text-xs last:mb-0">
                    {children}
                  </pre>
                ),
              }}
            >
              {content}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="whitespace-pre-wrap break-words">{content}</div>
        )}
      </div>
    </div>
  );
}

function TypingDot({ delay }: { delay: string }) {
  return (
    <span
      className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-[var(--blueprint)]"
      style={{ animationDelay: delay }}
    />
  );
}

function injectCitations(
  children: ReactNode,
  citationMap: Map<number, Citation>,
  onCitationClick?: (citation: Citation) => void,
): ReactNode {
  return Children.map(children, (child, index) => {
    if (typeof child === "string") {
      return renderWithCitations(child, citationMap, onCitationClick, `t-${index}`);
    }
    if (isValidElement<{ children?: ReactNode }>(child) && child.props.children != null) {
      return cloneElement(
        child,
        undefined,
        injectCitations(child.props.children, citationMap, onCitationClick),
      );
    }
    return child;
  });
}

function renderWithCitations(
  content: string,
  citationMap: Map<number, Citation>,
  onCitationClick: ((citation: Citation) => void) | undefined,
  keyPrefix: string,
) {
  const parts = content.split(/(\[\d+\])/g);
  return parts.map((part, index) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (!match) return <span key={`${keyPrefix}-${index}`}>{part}</span>;
    const sourceId = Number(match[1]);
    const citation = citationMap.get(sourceId);
    if (!citation) return <span key={`${keyPrefix}-${index}`}>{part}</span>;
    return (
      <button
        key={`${keyPrefix}-${index}`}
        type="button"
        className="mx-0.5 inline rounded-md bg-[var(--blueprint-soft)] px-1 font-semibold text-[var(--blueprint)] hover:bg-[var(--mist)]"
        onClick={() => onCitationClick?.(citation)}
      >
        [{sourceId}]
      </button>
    );
  });
}
