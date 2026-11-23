import { cn } from "@/lib/utils";
import type { DocumentStatus } from "@/lib/documents/types";

const STYLES: Record<DocumentStatus, string> = {
  uploaded: "bg-[var(--muted)] text-[var(--ink-soft)]",
  queued: "bg-amber-100 text-amber-900",
  processing: "bg-[var(--blueprint-soft)] text-[var(--blueprint)]",
  ready: "bg-emerald-100 text-emerald-900",
  failed: "bg-[var(--danger-soft)] text-[var(--danger)]",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
        STYLES[status],
      )}
    >
      {status}
    </span>
  );
}
