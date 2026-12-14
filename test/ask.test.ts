import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { answerOf, askContext, cleanHistory, demoAnswer, type AskRecord } from "../src/analysis/ask.js";
import { shownScore } from "../src/analysis/schema.js";

const record: AskRecord = {
  id: "abc",
  created_at: "2026-12-05T21:35:00Z",
  demo: false,
  input: { mode: "quick", text_excerpt: "Shark on the highway", urls: [], page: null },
  domains: [],
  report: { ...SAMPLE_NEWS_REPORT, sources: SAMPLE_NEWS_REPORT.sources.map((s) => ({ ...s, seen: true })) },
  research: { queries: ["shark highway photo"] },
};

describe("Ask AI", () => {
  it("cleans the conversation: alternating turns that start with a question and end with an answer", () => {
    expect(cleanHistory("nope")).toEqual([]);
    expect(
      cleanHistory([
        { role: "assistant", text: "Hello" },
        { role: "user", text: " Is it real? " },
        { role: "assistant", text: "No." },
        { role: "assistant", text: "It's a composite." },
        { role: "robot", text: "?" },
        { role: "user", text: "" },
        { role: "user", text: "Unanswered" },
      ]),
    ).toEqual([
      { role: "user", text: "Is it real?" },
      { role: "assistant", text: "It's a composite." },
    ]);
  });

  it("gives Claude the whole report and what was searched", () => {
    const text = askContext(record);
    expect(text).toContain("<review>");
    expect(text).toContain(SAMPLE_NEWS_REPORT.verdict.headline);
    expect(text).toContain("shark highway photo");
    expect(text).not.toContain("thumbnails");
    // The score the reader sees, weighted upward (8 shows as 12).
    expect(text).toContain(`"trust_score_the_reader_sees": ${shownScore(SAMPLE_NEWS_REPORT.verdict.trust_score)}`);
  });

  it("answers in plain text, without bold or the word viral, with the pages it cited", () => {
    const a = answerOf([
      { type: "text", text: "It **went viral** in 2017. ", citations: null },
      { type: "text", text: "See the fact-check.", citations: [{ type: "web_search_result_location", url: "https://example.org/x", title: "Fact check", cited_text: "", encrypted_index: "" }] },
    ] as never);
    expect(a).toEqual({ answer: "It spread widely in 2017. See the fact-check.", links: [{ title: "Fact check", url: "https://example.org/x" }] });
  });

  it("has a sample answer for demo mode", () => {
    const a = demoAnswer(record, "Is it real?");
    expect(a.answer).toMatch(/demo mode/);
    expect(a.answer).toContain(SAMPLE_NEWS_REPORT.verdict.headline);
    expect(a.links[0]!.url).toBe(SAMPLE_NEWS_REPORT.sources[0]!.url);
  });
});
