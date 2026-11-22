"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAppOrigin } from "@/lib/auth/app-url";
import { createClient } from "@/lib/supabase/server";

export async function signInWithGoogle(formData?: FormData) {
  const supabase = await createClient();
  const headerStore = await headers();

  let origin: string;
  try {
    origin = getAppOrigin(headerStore);
  } catch {
    redirect("/login?error=missing_origin");
  }

  const nextValue = formData?.get("next");
  const next =
    typeof nextValue === "string" && nextValue.startsWith("/") ? nextValue : "/documents";

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error || !data.url) {
    redirect(`/login?error=${encodeURIComponent(error?.message ?? "oauth_failed")}`);
  }

  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
