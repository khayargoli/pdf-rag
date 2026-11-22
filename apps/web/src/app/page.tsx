import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export default async function HomePage() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (data?.claims?.sub) {
      redirect("/documents");
    }
  } catch {
    // Env not configured yet — show the landing page.
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">PDF RAG</p>
      <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
        Ask questions over your PDFs
      </h1>
      <p className="max-w-2xl text-lg text-muted-foreground">
        Sign in with Google to manage documents and chat with page-level citations.
      </p>
      <div className="flex gap-3">
        <Link href="/login" className={cn(buttonVariants())}>
          Sign in with Google
        </Link>
        <Link href="/documents" className={cn(buttonVariants({ variant: "outline" }))}>
          Documents
        </Link>
      </div>
    </main>
  );
}
