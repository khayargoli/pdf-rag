import { cn } from "@/lib/utils";
import type { DocumentStatus } from "@/lib/documents/types";

const STYLES: Record<DocumentStatus, string> = {
  uploaded: "bg-neutral-100 text-neutral-700",
  queued: "bg-amber-50 text-amber-800",
  processing: "bg-sky-50 text-sky-800",
  ready: "bg-emerald-50 text-emerald-800",
  failed: "bg-red-50 text-red-800",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize",
        STYLES[status],
      )}
    >
      {status}
    </span>
  );
}
