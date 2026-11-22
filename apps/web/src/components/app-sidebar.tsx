"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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
};

export function AppSidebar({ email }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-card px-3 py-4">
      <div className="mb-6 px-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          PDF RAG
        </p>
        <p className="mt-1 truncate text-sm text-foreground">{email ?? "Signed in"}</p>
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <form action={signOut} className="mt-4 px-1">
        <Button type="submit" variant="outline" className="w-full">
          Sign out
        </Button>
      </form>
    </aside>
  );
}
