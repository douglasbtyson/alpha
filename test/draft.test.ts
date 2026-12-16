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
      tag: verdict.tag,
      key_issues: SAMPLE_NEWS_REPORT.key_issues,
      reviews: SAMPLE_NEWS_REPORT.reviews,
      // What the report has rated, for the alerts a review in progress shows.
      rated: {
        claims: SAMPLE_NEWS_REPORT.news!.claims.map((c) => ({ claim: c.claim, rating: c.rating })),
        vendor: null,
        product: null,
        media: SAMPLE_NEWS_REPORT.media!.items.map((m) => ({ ref: m.ref, label: m.label, rating: m.rating })),
      },
      settled: true,
    });
    // A rating shows only once it's written in full, with what it rates.
    const claimAt = JSON_TEXT.indexOf('"claims"');
    expect(at('"claims"', 30)?.rated).toBeUndefined();
    expect(extractDraft(JSON_TEXT.slice(0, JSON_TEXT.indexOf('"explanation"', claimAt)))?.rated?.claims).toHaveLength(1);
    // The verdict counts as settled only once its whole object is written.
    expect(at('"headline"', 30)?.settled).toBe(false);
    expect(at('"points"')?.settled).toBe(false);
    expect(at('"summary"')?.settled).toBe(true);
    // The subject shows only once it's written in full.
    expect(at('"subject"', 20)?.subject).toBeUndefined();
  });

  it("shows the key issues as they're written, the last one still being written, and what people say once its text starts", () => {
    const issues = JSON_TEXT.indexOf('"key_issues"');
    const second = JSON_TEXT.indexOf('"label"', JSON_TEXT.indexOf('"label"', issues) + 1);
    // Partway through the second key issue's text: the first is whole, the second as far as it goes.
    const cut = JSON_TEXT.indexOf('"text"', second) + 15;
    const d = extractDraft(JSON_TEXT.slice(0, cut))!;
    expect(d.key_issues).toHaveLength(2);
    expect(d.key_issues![0]).toEqual(SAMPLE_NEWS_REPORT.key_issues[0]);
    expect(SAMPLE_NEWS_REPORT.key_issues[1]!.text.startsWith(d.key_issues![1]!.text)).toBe(true);
    expect(d.key_issues![1]!.signal).toBe("");
    expect(d.reviews).toBeUndefined();
    // A brace inside a string doesn't end anything.
    const tricky = '{"verdict":{"rating":"mixed","trust_score":50,"confidence":"low","tag":"x","headline":"h"},"key_issues":[{"label":"A","text":"Uses } and ] in text","signal":"neutral","source_url":""},{"label":"B","text":"Next';
    expect(extractDraft(tricky)!.key_issues!.map((k) => k.text)).toEqual(["Uses } and ] in text", "Next"]);
    // A key issue that only says it's an ad is left out once it's written, as in the finished report.
    const ad = '{"verdict":{"rating":"mixed","trust_score":50,"confidence":"low","tag":"x","headline":"h"},"key_issues":[{"label":"Paid ad","text":"Marked Sponsored","signal":"concern","source_url":""},{"label":"Store age","text":"Registered 3 weeks ago';
    expect(extractDraft(ad)!.key_issues!.map((k) => k.label)).toEqual(["Store age"]);
    // What people say shows once its text has started.
    const reviews = JSON_TEXT.indexOf('"reviews"');
    expect(extractDraft(JSON_TEXT.slice(0, JSON_TEXT.indexOf('"text"', reviews) + 12))!.reviews).toMatchObject({ kind: SAMPLE_NEWS_REPORT.reviews.kind, tone: SAMPLE_NEWS_REPORT.reviews.tone });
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
