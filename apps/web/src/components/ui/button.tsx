import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold tracking-tight transition-[transform,background-color,box-shadow,color,border-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--blueprint)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--paper)] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--ink)] text-[var(--primary-foreground)] shadow-[0_10px_30px_-12px_rgba(11,19,32,0.55)] hover:bg-[var(--ink-soft)]",
        accent:
          "bg-[var(--accent)] text-white shadow-[0_12px_28px_-14px_rgba(232,93,4,0.7)] hover:bg-[var(--accent-hover)]",
        outline:
          "border border-[var(--line)] bg-white/70 text-[var(--ink)] backdrop-blur-sm hover:border-[var(--ink)] hover:bg-white",
        ghost: "text-[var(--ink-soft)] hover:bg-white/60 hover:text-[var(--ink)]",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 px-3.5 text-xs",
        lg: "h-12 px-7 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
