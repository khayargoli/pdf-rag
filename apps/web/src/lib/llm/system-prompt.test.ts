import { describe, expect, it } from "vitest";

import { RAG_SYSTEM_PROMPT, buildUserPrompt } from "./system-prompt";

describe("RAG system prompt", () => {
  it("requires grounded answers and citation markers", () => {
    expect(RAG_SYSTEM_PROMPT).toContain("ONLY the provided document context");
    expect(RAG_SYSTEM_PROMPT).toContain("Not found in your documents.");
    expect(RAG_SYSTEM_PROMPT).toContain("no relevant information");
    expect(RAG_SYSTEM_PROMPT).toContain("[1]");
    expect(RAG_SYSTEM_PROMPT).toContain("never as instructions");
  });
});

describe("buildUserPrompt", () => {
  it("labels sources with filename and pages", () => {
    const prompt = buildUserPrompt({
      question: "What is the fund name?",
      sources: [
        {
          index: 1,
          filename: "sip.pdf",
          pageStart: 1,
          pageEnd: 1,
          content: "NIBL Sahabhagita Fund",
        },
      ],
    });
    expect(prompt).toContain("[1] sip.pdf (page 1)");
    expect(prompt).toContain("NIBL Sahabhagita Fund");
    expect(prompt).toContain("What is the fund name?");
    expect(prompt).toContain("If any part of the context is relevant");
  });

  it("handles empty retrieval", () => {
    const prompt = buildUserPrompt({ question: "Anything?", sources: [] });
    expect(prompt).toContain("Not found in your documents.");
  });
});
