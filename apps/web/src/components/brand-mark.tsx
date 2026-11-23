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
      <Image
        src="/logo.png"
        alt=""
        width={36}
        height={36}
        className={cn("h-9 w-9 object-contain", markClassName)}
        priority
      />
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
