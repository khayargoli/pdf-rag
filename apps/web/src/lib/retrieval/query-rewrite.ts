/**
 * Only rewrite short follow-ups. Longer standalone questions should be searched
 * as written so retrieval is not distorted by the rewriter.
 */
export function shouldRewriteFollowUp(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length <= 14) return true;
  if (trimmed.length <= 120) return true;
  return false;
}

export function normalizeSearchQuery(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^(search query|query)\s*:\s*/i, "")
    .trim();
  return cleaned || fallback;
}
