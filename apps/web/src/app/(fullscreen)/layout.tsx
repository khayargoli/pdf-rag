import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export default async function FullscreenLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    redirect("/login");
  }

  return <div className="flex min-h-screen flex-col bg-[var(--ink)]">{children}</div>;
}
