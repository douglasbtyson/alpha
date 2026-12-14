import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_NOTHING_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import { canRefocus, chosenFocus, fociOf, refocusProblem } from "../src/lib/refocus";
import type { Report } from "../src/lib/types";

const report = (r: unknown) => r as Report;

describe("Refocus", () => {
  it("is offered on posts and products, not on something with nothing to verify", () => {
    expect(canRefocus(report(SAMPLE_VENDOR_REPORT))).toBe(true);
    expect(canRefocus(report(SAMPLE_NEWS_REPORT))).toBe(true);
    expect(canRefocus(report(SAMPLE_NOTHING_REPORT))).toBe(false);
  });

  it("offers the report's other focuses, never the review's own subject, at most three", () => {
    expect(fociOf(report(SAMPLE_VENDOR_REPORT))).toEqual(SAMPLE_VENDOR_REPORT.other_foci);
    const r = report({ ...SAMPLE_NEWS_REPORT, other_foci: ["Shark on Flooded I-95", "A", "B", "C", "D"] });
    expect(fociOf(r)).toEqual(["A", "B", "C"]);
  });

  it("builds a few for older reports from the rest of the report", () => {
    const vendor = fociOf(report({ ...SAMPLE_VENDOR_REPORT, other_foci: undefined }));
    expect(vendor[0]).toMatch(/^The product: /);
    expect(vendor).toContain(`The seller: ${SAMPLE_VENDOR_REPORT.vendor!.name}`);
    const news = fociOf(report({ ...SAMPLE_NEWS_REPORT, other_foci: undefined }));
    expect(news.length).toBeGreaterThan(0);
    expect(news.length).toBeLessThanOrEqual(3);
  });

  it("refocuses on what was written, else the focus chosen", () => {
    expect(chosenFocus("The Handbag Itself", "  ")).toBe("The Handbag Itself");
    expect(chosenFocus("The Handbag Itself", " the  shoes ")).toBe("the shoes");
    expect(chosenFocus(null, "")).toBe("");
  });

  it("says why a refocus couldn't start", () => {
    const old = Object.assign(new Error("Unknown API route."), { status: 404 });
    expect(refocusProblem(old)).toMatch(/latest troonooz/);
    const kept = Object.assign(new Error("troonooz didn't keep what this review was made from."), { status: 409 });
    expect(refocusProblem(kept)).toBe("troonooz didn't keep what this review was made from.");
    expect(refocusProblem(null)).toMatch(/Try again/);
  });
});
