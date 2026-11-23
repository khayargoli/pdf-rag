import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";
import { signInWithGoogle } from "@/lib/auth/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LoginPageProps = {
  searchParams: Promise<{ error?: string; next?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const error = params.error;
  const next = params.next && params.next.startsWith("/") ? params.next : "/documents";

  return (
    <main className="amp-shell">
      <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-6 py-16">
        <div className="amp-reveal mb-10">
          <Link href="/" className="inline-flex">
            <BrandMark />
          </Link>
        </div>

        <div className="amp-reveal amp-reveal-delay-1 rounded-[1.5rem] border border-[var(--line)] bg-white/80 p-8 shadow-[0_24px_60px_-36px_rgba(11,19,32,0.45)] backdrop-blur-md">
          <div className="space-y-3">
            <h1 className="amp-brand text-4xl text-[var(--ink)]">Sign in</h1>
            <p className="font-[family-name:var(--font-serif)] text-lg leading-relaxed text-[var(--ink-soft)]">
              Use Google to open your private PDF library and start asking
              grounded questions.
            </p>
          </div>

          {error ? (
            <p className="mt-5 rounded-xl border border-[var(--danger)]/20 bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
              Sign-in failed: {decodeURIComponent(error)}
            </p>
          ) : null}

          <form action={signInWithGoogle} className="mt-8 space-y-3">
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="accent" className="w-full" size="lg">
              Continue with Google
            </Button>
          </form>

          <Link
            href="/how-it-works"
            className={cn(buttonVariants({ variant: "ghost" }), "mt-3 w-full")}
          >
            How it works?
          </Link>
        </div>
      </div>
    </main>
  );
}
