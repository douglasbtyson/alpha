import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { repairReport } from "../src/analysis/repair.js";
import { NO_REVIEWS, ReportSchema } from "../src/analysis/schema.js";

describe("repairReport: the one-screen briefing", () => {
  it("reads reviews sent as null or left out as none, so the report isn't written again", () => {
    for (const reviews of [null, undefined]) {
      const fixed = repairReport({ ...SAMPLE_NEWS_REPORT, reviews }) as Record<string, unknown>;
      expect(fixed.reviews).toEqual(NO_REVIEWS);
      expect(ReportSchema.safeParse(fixed).success).toBe(true);
    }
  });

  it("fills a briefing left out of an older-style report with empty parts", () => {
    const { synopsis: _s, key_issues: _k, reviews: _r, ...rest } = SAMPLE_NEWS_REPORT;
    const fixed = repairReport(rest) as Record<string, unknown>;
    expect(fixed).toMatchObject({ synopsis: "", key_issues: [], reviews: NO_REVIEWS });
    expect(ReportSchema.safeParse(fixed).success).toBe(true);
  });

  it("maps everyday words to a key issue's signal and the reviews' tone", () => {
    const fixed = repairReport({
      ...SAMPLE_NEWS_REPORT,
      key_issues: [
        { ...SAMPLE_NEWS_REPORT.key_issues[0]!, signal: "Negative" },
        { ...SAMPLE_NEWS_REPORT.key_issues[1]!, signal: "positive", source_url: null },
      ],
      reviews: { ...SAMPLE_NEWS_REPORT.reviews, tone: "neutral" },
    });
    const parsed = ReportSchema.safeParse(fixed);
    expect(parsed.success).toBe(true);
    expect(parsed.data!.key_issues.map((k) => [k.signal, k.source_url])).toEqual([
      ["concern", SAMPLE_NEWS_REPORT.key_issues[0]!.source_url],
      ["reassuring", ""],
    ]);
    expect(parsed.data!.reviews.tone).toBe("mixed");
  });

  it("still sends back reviews with text but no kind, rather than guessing", () => {
    const { kind: _kind, ...reviews } = SAMPLE_NEWS_REPORT.reviews;
    expect(ReportSchema.safeParse(repairReport({ ...SAMPLE_NEWS_REPORT, reviews })).success).toBe(false);
  });
});
