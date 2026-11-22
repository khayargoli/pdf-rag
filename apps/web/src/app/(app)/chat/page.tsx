import { ChatPageClient } from "@/components/chat/chat-page-client";
import { createClient } from "@/lib/supabase/server";

export default async function ChatPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, filename")
    .eq("status", "ready")
    .order("created_at", { ascending: false });

  return (
    <ChatPageClient
      documents={(data ?? []).map((d) => ({
        id: d.id as string,
        filename: d.filename as string,
      }))}
    />
  );
}
