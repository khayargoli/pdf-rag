import { readFile } from "fs/promises";
import path from "path";

/**
 * Prefer the web content copy (always present in Vercel Root Directory builds),
 * then fall back to the monorepo docs path for local checkouts.
 */
export async function loadRagSystemOverview(): Promise<string> {
  const candidates = [
    path.join(process.cwd(), "content", "rag-system-overview.md"),
    path.join(process.cwd(), "..", "..", "docs", "rag-system-overview.md"),
    path.join(process.cwd(), "..", "docs", "rag-system-overview.md"),
  ];

  for (const candidate of candidates) {
    try {
      return await readFile(candidate, "utf8");
    } catch {
      // try next
    }
  }

  throw new Error("Could not find rag-system-overview.md");
}
