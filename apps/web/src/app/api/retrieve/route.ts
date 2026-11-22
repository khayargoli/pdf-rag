import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { retrieve } from "@/lib/retrieval/retrieve";

export const runtime = "nodejs";

const bodySchema = z.object({
  query: z.string().trim().min(1).max(2000),
  documentIds: z.array(z.string().uuid()).max(50).optional(),
  matchCount: z.number().int().min(1).max(50).optional(),
});

export async function POST(request: Request) {
  const { errorResponse } = await requireUser();
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const results = await retrieve(parsed.data.query, {
      documentIds: parsed.data.documentIds,
      matchCount: parsed.data.matchCount,
    });
    return NextResponse.json({ query: parsed.data.query, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Retrieval failed";
    const status = message === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
