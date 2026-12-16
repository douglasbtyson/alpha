import { describe, expect, it } from "vitest";
// The server's own sample reports, so the app is tested against the real report shape.
import { SAMPLE_NEWS_REPORT, SAMPLE_NOTHING_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import { ratedAlerts, ratedOf } from "../../src/analysis/alerts";
import { BRIEF_ALERTS, reportAlerts, reviewAlerts, shownAlerts } from "../src/lib/alerts";
import { buildTree } from "../src/lib/tree";
import type { JobAlert, Report } from "../src/lib/types";

const now = new Date(2026, 11, 16, 12).getTime();
const known: JobAlert = { kind: "claim", tone: "bad", label: "False claim", text: "A shark  swam on I-95 ", known_since: new Date(2026, 11, 9, 17).toISOString() };

describe("alerts on a finished review", () => {
  it("lists what the server kept with the review, near the top of its briefing", () => {
    const alerts: JobAlert[] = [known, { kind: "media", tone: "bad", label: "Manipulated picture", text: "Flood photo" }];
    const { brief } = buildTree({ id: "abc", report: SAMPLE_NEWS_REPORT as unknown as Report, alerts }, now);
    expect(brief.alerts).toEqual([
      { tone: "bad", label: "False claim", text: "A shark swam on I-95", since: "known since Dec 9" },
      { tone: "bad", label: "Manipulated picture", text: "Flood photo", since: "" },
    ]);
    // None kept: none listed, whatever the report says.
    expect(buildTree({ id: "abc", report: SAMPLE_NEWS_REPORT as unknown as Report, alerts: [] }, now).brief.alerts).toEqual([]);
  });

  it("works them out from the report for a review made before the server kept them, as the server would", () => {
    for (const sample of [SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT, SAMPLE_NOTHING_REPORT]) {
      expect(reportAlerts(sample as unknown as Report)).toEqual(ratedAlerts(ratedOf(sample)));
    }
    expect(reviewAlerts({ report: SAMPLE_NEWS_REPORT as unknown as Report }, now).map((a) => a.label)).toEqual(["False claim", "Manipulated picture"]);
    expect(reviewAlerts({ report: SAMPLE_NOTHING_REPORT as unknown as Report }, now)).toEqual([]);
  });

  it("shows only a few, and never one without words", () => {
    const many = Array.from({ length: 6 }, (_, i): JobAlert => ({ kind: "media", tone: "bad", label: "Manipulated picture", text: `Photo ${i}` }));
    expect(shownAlerts(many, BRIEF_ALERTS, now)).toHaveLength(BRIEF_ALERTS);
    expect(shownAlerts([{ ...known, text: " " }, { ...known, label: "" }], 3, now)).toEqual([]);
    expect(shownAlerts(null, 3, now)).toEqual([]);
  });
});
