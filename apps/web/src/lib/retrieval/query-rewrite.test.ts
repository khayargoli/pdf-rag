import { describe, expect, it } from "vitest";

import { normalizeSearchQuery, shouldRewriteFollowUp } from "./query-rewrite";

describe("shouldRewriteFollowUp", () => {
  it("rewrites short follow-ups", () => {
    expect(shouldRewriteFollowUp("What about 2024?")).toBe(true);
    expect(shouldRewriteFollowUp("and his role there?")).toBe(true);
  });

  it("skips long standalone questions", () => {
    expect(
      shouldRewriteFollowUp(
        "Summarize the candidate experience at WÖRK in Heidelberg during 2024 including platforms and AI work in detail from the resume.",
      ),
    ).toBe(false);
  });
});

describe("normalizeSearchQuery", () => {
  it("strips quotes and labels", () => {
    expect(normalizeSearchQuery('"WÖRK Heidelberg 2024"', "fallback")).toBe(
      "WÖRK Heidelberg 2024",
    );
    expect(normalizeSearchQuery("Query: resume experience", "fallback")).toBe(
      "resume experience",
    );
  });

  it("falls back when empty", () => {
    expect(normalizeSearchQuery("   ", "original")).toBe("original");
  });
});
