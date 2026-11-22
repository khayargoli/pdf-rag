import { NextResponse } from "next/server";

import { getAppOrigin } from "@/lib/auth/app-url";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  let next = searchParams.get("next") ?? "/documents";

  if (!next.startsWith("/")) {
    next = "/documents";
  }

  const headerStore = new Headers(request.headers);
  let origin: string;
  try {
    origin = getAppOrigin(headerStore);
  } catch {
    origin = new URL(request.url).origin;
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
