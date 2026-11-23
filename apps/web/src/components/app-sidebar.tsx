"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/documents", label: "Documents" },
  { href: "/chat", label: "Chat" },
  ...(process.env.NODE_ENV !== "production"
    ? ([{ href: "/dev/retrieve", label: "Retrieve debug" }] as const)
    : []),
];

type AppSidebarProps = {
  email?: string | null;
  className?: string;
};

export function AppSidebar({ email, className }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        "flex h-full w-60 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--ink)] px-3 py-5 text-white",
        className,
      )}
    >
      <div className="mb-8 px-2">
        <BrandMark variant="onDark" markClassName="h-8 w-8" />
        <p className="mt-3 truncate text-xs text-white/55">{email ?? "Signed in"}</p>
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-white text-[var(--ink)]"
                  : "text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <form action={signOut} className="mt-4 px-1">
        <Button
          type="submit"
          variant="outline"
          className="w-full border-white/20 bg-transparent text-white hover:border-white hover:bg-white/10"
        >
          Sign out
        </Button>
      </form>
    </aside>
  );
}
