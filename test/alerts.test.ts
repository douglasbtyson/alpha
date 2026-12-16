import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import { alertLines, finalAlerts, claimAlerts, draftAlerts, MAX_ALERTS, sellerAlerts, siteAlerts, withAlerts, withoutOverturned, type Alert } from "../src/analysis/alerts.js";
import type { ReportDraft } from "../src/analysis/draft.js";
import type { KnownClaim } from "../src/knowledge/claims.js";

const claim = (over: Partial<KnownClaim>): KnownClaim => ({
  text: "A shark swam on the flooded I-95",
  stance: "false",
  confirmed: true,
  explanation: "",
  sources: ["https://example.org/fact-check"],
  firstSeen: "2026-12-01T10:00:00.000Z",
  lastChecked: "2026-12-09T10:00:00.000Z",
  checks: 2,
  reportIds: ["a", "b"],
  disputed: false,
  ...over,
});

const draft = (rated: Partial<NonNullable<ReportDraft["rated"]>>): ReportDraft => ({
  rating: null,
  trust_score: null,
  confidence: null,
  headline: "",
  summary: "",
  explanation: "",
  settled: false,
  rated: { claims: [], vendor: null, product: null, media: [], ...rated },
});

describe("alerts for a review in progress", () => {
  it("says what the claim database has confirmed, false or true, and never what it hasn't", () => {
    expect(claimAlerts([claim({}), claim({ text: "Austin got a $500K match", stance: "true", sources: [] }), claim({ text: "Unsettled", confirmed: false })])).toEqual([
      { kind: "claim", tone: "bad", label: "False claim", text: "A shark swam on the flooded I-95", known_since: "2026-12-09T10:00:00.000Z", source_url: "https://example.org/fact-check" },
      { kind: "claim", tone: "good", label: "Confirmed claim", text: "Austin got a $500K match", known_since: "2026-12-09T10:00:00.000Z" },
    ]);
  });

  it("names a seller found untrustworthy, and a store website registered days ago (never a big platform)", () => {
    const seller = { domain: "luxe-outlet.shop", name: "Luxe Outlet", verdict: "likely_scam", summary: "", lastChecked: "2026-12-09T10:00:00.000Z", checks: 1 };
    expect(sellerAlerts([seller])[0]).toMatchObject({ kind: "seller", tone: "bad", label: "Likely scam seller", text: "Luxe Outlet (luxe-outlet.shop)" });
    const site = (domain: string, ageDays: number | null) => ({ domain, registered: null, ageDays, registrar: null, error: null });
    expect(siteAlerts([site("luxe-outlet.shop", 12), site("old-store.com", 4000), site("facebook.com", 3), site("unknown.shop", null)])).toEqual([
      { kind: "site", tone: "bad", label: "New website", text: "luxe-outlet.shop was registered 12 days ago" },
    ]);
  });

  it("says what the report finds as it's written, but not that a picture is AI-generated", () => {
    const found = draftAlerts(
      draft({
        claims: [
          { claim: "A shark swam on I-95", rating: "contradicted" },
          { claim: "The storm hit Florida", rating: "supported" },
        ],
        vendor: { name: "Luxe Outlet", website: "luxe-outlet.shop", rating: "high_risk" },
        product: { name: "Designer handbag", rating: "poor" },
        media: [
          { ref: "img1", label: "Flood photo", rating: "manipulated" },
          { ref: "img2", label: "Storm art", rating: "ai_generated" },
          { ref: "vid1", label: "News clip", rating: "out_of_context" },
        ],
      }),
    );
    expect(found.map((a) => `${a.label}: ${a.text}`)).toEqual([
      "False claim: A shark swam on I-95",
      "High-risk seller: Luxe Outlet",
      "Poor product: Designer handbag",
      "Manipulated picture: Flood photo",
      "Out-of-context video: News clip",
    ]);
    expect(found.every((a) => a.tone === "bad" && !a.known_since)).toBe(true);
  });

  it("never repeats one, keeps what was known first, and shows only a few", () => {
    const known = claimAlerts([claim({})]);
    const again: Alert = { kind: "claim", tone: "bad", label: "False claim", text: "Shark swam on flooded I-95" };
    const seller: Alert = { kind: "seller", tone: "bad", label: "Likely scam seller", text: "Luxe Outlet" };
    const merged = withAlerts(known, [again, seller, { ...seller, text: "Luxe Outlet (luxe-outlet.shop)" }]);
    expect(merged).toHaveLength(2);
    expect(merged[0]!.known_since).toBeDefined();
    const many = Array.from({ length: 9 }, (_, i): Alert => ({ kind: "media", tone: "bad", label: "Manipulated picture", text: `Photo ${i}` }));
    expect(withAlerts([], many)).toHaveLength(MAX_ALERTS);
  });

  it("drops a known claim once this review's own report rates it the other way", () => {
    const known = claimAlerts([claim({})]);
    expect(withoutOverturned(known, draft({ claims: [{ claim: "A shark swam on the flooded I-95", rating: "supported" }] }))).toEqual([]);
    expect(withoutOverturned(known, draft({ claims: [{ claim: "A shark swam on the flooded I-95", rating: "contradicted" }] }))).toEqual(known);
    expect(withoutOverturned(known, draft({ claims: [{ claim: "A shark swam on the flooded I-95", rating: "unverifiable" }] }))).toEqual(known);
  });

  it("keeps on the finished review what its report found, and what was known only where the report bears it out", () => {
    const shark = claimAlerts([claim({ text: "Shark swimming on flooded I-95 during the hurricane this week" })]);
    const other = claimAlerts([claim({ text: "Gas will cost one dollar next week" })]);
    const seller: Alert = { kind: "seller", tone: "bad", label: "Likely scam seller", text: "Luxe Outlet", known_since: "2026-12-09T10:00:00.000Z" };
    const site: Alert = { kind: "site", tone: "bad", label: "New website", text: "shark-news.site was registered 3 days ago" };
    const stale: Alert = { kind: "product", tone: "bad", label: "Poor product", text: "From a first try's draft" };
    const kept = finalAlerts([...other, ...shark, seller, site, stale], SAMPLE_NEWS_REPORT);
    // The known claim the report also found false stays, once, with since when; the one the material didn't make,
    // the seller of a report with nothing sold, and a leftover from a draft are gone; the website's age comes last.
    expect(kept.map((a) => a.label)).toEqual(["False claim", "Manipulated picture", "New website"]);
    expect(kept[0]).toMatchObject({ text: "Shark swimming on flooded I-95 during the hurricane this week", known_since: "2026-12-09T10:00:00.000Z" });
    // A known seller stays when the report found a seller it doesn't trust, and goes when it found a trusted one.
    const vendor = SAMPLE_VENDOR_REPORT.vendor!;
    const same = { ...seller, text: `${vendor.name} (${vendor.website})` };
    const sellers = (known: Alert[], report = SAMPLE_VENDOR_REPORT) => finalAlerts(known, report).filter((a) => a.kind === "seller");
    expect(sellers([same])).toEqual([same]);
    // Another seller than the one the report found goes; the report's own finding stands alone.
    expect(sellers([seller]).some((a) => a.known_since)).toBe(false);
    expect(sellers([same], { ...SAMPLE_VENDOR_REPORT, vendor: { ...vendor, rating: "reputable" as const } })).toEqual([]);
  });

  it("writes them as lines of a notification, two at most", () => {
    const good = claimAlerts([claim({ stance: "true", text: "The storm hit Florida" })]);
    const bad: Alert = { kind: "seller", tone: "bad", label: "Likely scam seller", text: "Luxe Outlet" };
    expect(alertLines([...good, bad, bad])).toEqual(["\u2713 Confirmed claim: The storm hit Florida", "\u26A0\uFE0F Likely scam seller: Luxe Outlet"]);
  });
});
