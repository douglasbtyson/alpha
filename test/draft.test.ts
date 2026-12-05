import { describe, expect, it } from "vitest";
import { extractDraft } from "../src/analysis/draft.js";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";

// In the schema's order: the verdict, then the briefing (synopsis, key issues, reviews, bottom line).
const { verdict, synopsis, key_issues, reviews, summary, ...rest } = SAMPLE_NEWS_REPORT;
const JSON_TEXT = JSON.stringify({ verdict, synopsis, key_issues, reviews, summary, ...rest });

describe("extractDraft", () => {
  it("returns nothing before any useful field has arrived", () => {
    expect(extractDraft("")).toBeNull();
    expect(extractDraft('{"verdict": {"rat')).toBeNull();
  });

  it("shows fields as they complete, never a half-written number or label", () => {
    const at = (needle: string, extra = 0) => extractDraft(JSON_TEXT.slice(0, JSON_TEXT.indexOf(needle) + extra));
    expect(at('"trust_score"')).toMatchObject({ rating: "untrustworthy", trust_score: null });
    expect(at('"trust_score":8', 13)).toMatchObject({ trust_score: null }); // "8" could still become "85"
    expect(at('"confidence"')).toMatchObject({ trust_score: 8 });
    // The synopsis shows as it's written, right after the verdict.
    const early = at('"synopsis"', 30)!;
    expect(early.headline).toBe(verdict.headline);
    expect(synopsis.startsWith(early.synopsis!)).toBe(true);
    expect(early.summary).toBe("");
    const partial = at('"summary"', 40)!;
    expect(partial.synopsis).toBe(synopsis);
    expect(partial.summary.length).toBeGreaterThan(0);
    expect(summary.startsWith(partial.summary)).toBe(true);
    expect(extractDraft(JSON_TEXT)).toEqual({
      rating: "untrustworthy",
      trust_score: 8,
      confidence: "high",
      headline: verdict.headline,
      summary,
      explanation: SAMPLE_NEWS_REPORT.background.simple,
      subject: SAMPLE_NEWS_REPORT.content.subject,
      synopsis,
      settled: true,
    });
    // The verdict counts as settled only once its whole object is written.
    expect(at('"headline"', 30)?.settled).toBe(false);
    expect(at('"points"')?.settled).toBe(false);
    expect(at('"summary"')?.settled).toBe(true);
    // The subject shows only once it's written in full.
    expect(at('"subject"', 20)?.subject).toBeUndefined();
  });

  it("gives a true story with the wrong date at least 50 while it's written, too", () => {
    const text = (flag: boolean) =>
      `{"verdict":{"true_story_wrong_date":${flag},"rating":"untrustworthy","trust_score":20,"confidence":"high","tag":"True story • wrong date","headline":"Old story, new date"},"synopsis":"x`;
    expect(extractDraft(text(true))).toMatchObject({ rating: "mixed", trust_score: 50, settled: true });
    expect(extractDraft(text(false))).toMatchObject({ rating: "untrustworthy", trust_score: 20 });
  });

  it("decodes escapes and ignores look-alike keys", () => {
    const d = extractDraft('{"vendor":{"reputation_summary":"no"},"verdict":{"headline":"Say \\"hi\\"\\n\\u00e9"},"summary":"ok"}');
    expect(d).toMatchObject({ headline: 'Say "hi"\né', summary: "ok" });
  });

  it("never throws on garbage", () => {
    for (const junk of ['{"verdict":{"headline":"\\', '"summary":"\\u12', "}}}{{{", '{"verdict":{"trust_score":1e999,']) {
      expect(() => extractDraft(junk)).not.toThrow();
    }
  });
});
