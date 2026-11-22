import { describe, expect, it } from "vitest";
import { z } from "zod";

const bodySchema = z.object({
  query: z.string().trim().min(1).max(2000),
  documentIds: z.array(z.string().uuid()).max(50).optional(),
  matchCount: z.number().int().min(1).max(50).optional(),
});

describe("retrieve API body schema", () => {
  it("accepts a valid query", () => {
    expect(
      bodySchema.safeParse({
        query: "What is SIP cancellation?",
        matchCount: 5,
      }).success,
    ).toBe(true);
  });

  it("rejects empty query", () => {
    expect(bodySchema.safeParse({ query: "   " }).success).toBe(false);
  });
});
