"use client";

import type { Citation } from "@/lib/chat/citations";
import { cn } from "@/lib/utils";

type MessageBubbleProps = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  onCitationClick?: (citation: Citation) => void;
};

export function MessageBubble({
  role,
  content,
  citations = [],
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
        <div className="whitespace-pre-wrap break-words">
          {role === "assistant"
            ? renderWithCitations(content, citationMap, onCitationClick)
            : content}
        </div>
        {role === "assistant" && citations.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {citations.map((citation) => (
              <button
                key={`${citation.chunkId}-${citation.sourceId}`}
                type="button"
                className="rounded-full border border-[var(--line)] bg-[var(--blueprint-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--blueprint)] hover:border-[var(--blueprint)]"
                onClick={() => onCitationClick?.(citation)}
              >
                [{citation.sourceId}] {citation.filename} p.{citation.pageStart}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function renderWithCitations(
  content: string,
  citationMap: Map<number, Citation>,
  onCitationClick?: (citation: Citation) => void,
) {
  const parts = content.split(/(\[\d+\])/g);
  return parts.map((part, index) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (!match) return <span key={index}>{part}</span>;
    const sourceId = Number(match[1]);
    const citation = citationMap.get(sourceId);
    if (!citation) return <span key={index}>{part}</span>;
    return (
      <button
        key={index}
        type="button"
        className="mx-0.5 inline rounded-md bg-[var(--blueprint-soft)] px-1 font-semibold text-[var(--blueprint)] hover:bg-[var(--mist)]"
        onClick={() => onCitationClick?.(citation)}
      >
        [{sourceId}]
      </button>
    );
  });
}
