import { notFound } from "next/navigation";

import { RetrieveDebugClient } from "@/components/dev/retrieve-debug-client";
import { createClient } from "@/lib/supabase/server";

export default async function RetrieveDebugPage() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEV_RETRIEVE !== "true") {
    notFound();
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, filename, status")
    .eq("status", "ready")
    .order("created_at", { ascending: false });

  return (
    <RetrieveDebugClient
      documents={(data ?? []).map((d) => ({
        id: d.id as string,
        filename: d.filename as string,
      }))}
    />
  );
}
