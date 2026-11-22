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
          "max-w-[85%] space-y-2 rounded-lg px-3 py-2 text-sm",
          role === "user"
            ? "bg-neutral-900 text-neutral-50"
            : "border border-neutral-200 bg-white text-neutral-900",
        )}
      >
        <div className="whitespace-pre-wrap break-words">
          {role === "assistant" ? renderWithCitations(content, citationMap, onCitationClick) : content}
        </div>
        {role === "assistant" && citations.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {citations.map((citation) => (
              <button
                key={`${citation.chunkId}-${citation.sourceId}`}
                type="button"
                className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs text-neutral-700 hover:bg-neutral-100"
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
        className="mx-0.5 inline rounded bg-sky-50 px-1 font-medium text-sky-800 hover:bg-sky-100"
        onClick={() => onCitationClick?.(citation)}
      >
        [{sourceId}]
      </button>
    );
  });
}
