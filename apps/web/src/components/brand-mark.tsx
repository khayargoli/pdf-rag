import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  markClassName?: string;
  variant?: "default" | "onDark";
};

export function BrandMark({
  className,
  markClassName,
  variant = "default",
}: BrandMarkProps) {
  const onDark = variant === "onDark";

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 40 40"
        aria-hidden
        className={cn("amp-hero-mark h-9 w-9", markClassName)}
      >
        <rect
          x="3"
          y="3"
          width="34"
          height="34"
          rx="10"
          fill={onDark ? "#ffffff" : "var(--ink)"}
        />
        <path
          d="M12 27V13h7.2c3.2 0 5.2 1.7 5.2 4.3 0 1.7-.9 3-2.4 3.6L28 27h-4.1l-5.1-5.5H16V27H12Zm4-8.8h3c1.5 0 2.4-.7 2.4-1.9S20.5 14.5 19 14.5h-3v3.7Z"
          fill={onDark ? "var(--ink)" : "#ffffff"}
        />
        <path
          d="M11 30.5h18"
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span
        className={cn(
          "amp-brand text-[1.35rem] sm:text-xl",
          onDark ? "text-white" : "text-[var(--ink)]",
        )}
      >
        AskMyPDFs
      </span>
    </div>
  );
}
