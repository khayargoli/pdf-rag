import Image from "next/image";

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
      <span
        className={cn(
          "inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--line)] bg-white p-0.5 shadow-sm",
          markClassName,
        )}
      >
        <Image
          src="/logo.png"
          alt=""
          width={36}
          height={36}
          className="h-full w-full rounded-lg object-cover"
          priority
        />
      </span>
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
