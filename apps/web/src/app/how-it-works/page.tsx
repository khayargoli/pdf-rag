import Link from "next/link";
import type { Metadata } from "next";

import { BrandMark } from "@/components/brand-mark";
import { MarkdownDoc } from "@/components/markdown-doc";
import { buttonVariants } from "@/components/ui/button";
import { loadRagSystemOverview } from "@/lib/content/load-overview";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "How it works",
  description: "How AskMyPDFs ingests PDFs and answers questions with citations.",
};

export default async function HowItWorksPage() {
  const content = await loadRagSystemOverview();

  return (
    <main className="amp-shell">
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-6 pb-20 pt-8 sm:px-8">
        <header className="amp-reveal mb-10 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex">
            <BrandMark />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
              Home
            </Link>
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "accent", size: "sm" }))}
            >
              Sign in
            </Link>
          </div>
        </header>

        <div className="amp-reveal amp-reveal-delay-1 rounded-[1.5rem] border border-[var(--line)] bg-white/85 p-6 shadow-[0_24px_60px_-40px_rgba(11,19,32,0.4)] backdrop-blur-md sm:p-10">
          <MarkdownDoc content={content} />
        </div>
      </div>
    </main>
  );
}
