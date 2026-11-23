import Link from "next/link";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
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
    <main className="amp-shell">
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 pb-16 pt-8 sm:px-10">
        <header className="amp-reveal flex items-center justify-between">
          <BrandMark />
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Sign in
          </Link>
        </header>

        <section className="relative mt-16 flex flex-1 flex-col justify-center gap-8 pb-10 sm:mt-20 lg:mt-8 lg:max-w-[58%]">
          <p className="amp-reveal amp-reveal-delay-1 inline-flex w-fit items-center gap-2 rounded-full border border-[var(--line)] bg-white/70 px-3 py-1 text-xs font-semibold tracking-[0.14em] text-[var(--blueprint)] uppercase backdrop-blur-sm">
            Private PDF Q&amp;A
          </p>

          <h1 className="amp-reveal amp-reveal-delay-2 amp-brand max-w-[11ch] text-[clamp(3.4rem,9vw,6.4rem)] text-[var(--ink)]">
            AskMyPDFs
          </h1>

          <p className="amp-reveal amp-reveal-delay-3 max-w-xl font-[family-name:var(--font-serif)] text-xl leading-relaxed text-[var(--ink-soft)] sm:text-2xl">
            Upload your documents. Ask anything. Get answers with page-level
            citations — not guesses.
          </p>

          <div className="amp-reveal amp-reveal-delay-4 flex flex-wrap items-center gap-3">
            <Link href="/login" className={cn(buttonVariants({ variant: "accent", size: "lg" }))}>
              Sign in with Google
            </Link>
            <Link
              href="/how-it-works"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
            >
              How it works?
            </Link>
          </div>
        </section>

        <footer className="amp-reveal amp-reveal-delay-4 mt-auto pt-10">
          <p className="text-sm text-[var(--ink-soft)]">
            Built by{" "}
            <span className="font-semibold text-[var(--ink)]">Biswas Khayargoli</span>
          </p>
        </footer>

        <aside
          aria-hidden
          className="pointer-events-none absolute right-[-4%] bottom-[8%] hidden w-[min(42vw,420px)] lg:block"
        >
          <div className="amp-reveal amp-reveal-delay-3 relative aspect-[4/5] rotate-3 rounded-[1.5rem] border border-[var(--line)] bg-white/80 p-5 shadow-[0_30px_80px_-40px_rgba(11,19,32,0.55)] backdrop-blur-md">
            <div className="mb-4 flex items-center justify-between text-[0.7rem] font-semibold tracking-wide text-[var(--muted-foreground)] uppercase">
              <span>Source · page 12</span>
              <span className="rounded-full bg-[var(--blueprint-soft)] px-2 py-0.5 text-[var(--blueprint)]">
                [1]
              </span>
            </div>
            <div className="space-y-2">
              <div className="h-2.5 w-[92%] rounded-full bg-[var(--mist)]" />
              <div className="h-2.5 w-[78%] rounded-full bg-[var(--mist)]" />
              <div
                className="h-2.5 w-[86%] rounded-full"
                style={{
                  background:
                    "color-mix(in oklab, var(--accent) 35%, var(--mist))",
                }}
              />
              <div className="h-2.5 w-[64%] rounded-full bg-[var(--mist)]" />
              <div className="mt-6 h-2.5 w-[88%] rounded-full bg-[var(--mist)]" />
              <div className="h-2.5 w-[72%] rounded-full bg-[var(--mist)]" />
            </div>
            <p className="mt-8 font-[family-name:var(--font-serif)] text-sm leading-relaxed text-[var(--ink-soft)]">
              “Revenue grew 18% year over year, driven by enterprise renewals…”
            </p>
            <div className="absolute -left-6 top-16 rounded-2xl border border-[var(--line)] bg-[var(--ink)] px-4 py-3 text-sm text-white shadow-xl">
              Where did Q3 revenue come from?
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
