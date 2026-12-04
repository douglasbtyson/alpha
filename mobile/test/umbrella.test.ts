import { describe, expect, it } from "vitest";
import type { RelatedAudit, RelatedAudits } from "../src/lib/types";
import { shortReason, titleParts, umbrellaKind, umbrellaSub, umbrellaTopics } from "../src/lib/umbrella";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const HOUR = 3_600_000;

function audit(id: string, over: Partial<RelatedAudit> = {}): RelatedAudit {
  return {
    id,
    created_at: new Date(NOW - HOUR).toISOString(),
    subject: "Ad: 90%-off designer handbags",
    headline: "Likely scam store: weeks-old site",
    summary: "Don't buy: the store is weeks old.",
    rating: "untrustworthy",
    trust_score: 8,
    content_type: "advertisement",
    platform: "Instagram",
    thumbnail_url: null,
    disputed: false,
    reasons: [],
    ...over,
  };
}

const data = (over: Partial<RelatedAudits> = {}): RelatedAudits => ({
  audit: audit("a1"),
  recent: [audit("a1"), audit("a2", { subject: "Post: shark on a flooded I-95", content_type: "social_post", rating: "trustworthy", trust_score: 91 })],
  similar: [audit("a3", { reasons: ["Same seller: Luxe Bags Outlet", "Also an ad"] }), audit("a4", { reasons: ["Also about handbag, designer"] })],
  recent_since: new Date(NOW - 2 * HOUR).toISOString(),
  recent_hours: 24,
  ...over,
});

describe("umbrella trees", () => {
  it("makes each recent audit a branch, marking the one you came from", () => {
    const topics = umbrellaTopics("recent", data(), "a1", NOW);
    expect(topics.map((t) => [t.id, t.title, t.icon, t.badge, t.tone])).toEqual([
      ["a1", "90%-off designer handbags", "📣", "This audit", "bad"],
      ["a2", "Shark on a flooded I-95", "💬", "Trustworthy", "good"],
    ]);
    // Every branch links to its audit; the one you came from leads back to it.
    expect(topics[0]).toMatchObject({ reportId: "a1", action: "Back to this audit ›" });
    expect(topics[0]!.note).toBe("The audit you came from · Audited 1 hr ago");
    expect(topics[1]!.action).toBeUndefined();
    expect(topics[1]!.reportId).toBe("a2");
    expect(topics[1]!.detail).toBe("Likely scam store: weeks-old site");
    expect(topics[1]!.leaves[0]!.title).toBe("Trustworthy · 91 · Post");
  });

  it("shows why each similar audit is alike, short on the card and in full when open, after the one you came from", () => {
    const topics = umbrellaTopics("similar", data(), "a1", NOW);
    expect(topics.map((t) => [t.id, t.badge])).toEqual([
      ["a1", "This audit"],
      ["a3", "Same seller"],
      ["a4", "About handbag"],
    ]);
    expect(topics[1]!.leaves.map((l) => l.title)).toEqual(["Untrustworthy · 8 · Ad", "Don't buy: the store is weeks old.", "Same seller: Luxe Bags Outlet", "Also an ad"]);
    // The audit you came from is on the Recent tree too, even when it's older than the rest.
    expect(umbrellaTopics("recent", data({ recent: [audit("a2")] }), "a1", NOW).map((t) => t.id)).toEqual(["a1", "a2"]);
  });

  it("says what each tree covers", () => {
    // No counts.
    expect(umbrellaSub("recent", data(), NOW)).toBe("The last 24 hours");
    expect(umbrellaSub("recent", data({ recent_since: new Date(NOW - 50 * HOUR).toISOString() }), NOW)).toBe("The newest audits");
    expect(umbrellaSub("similar", data(), NOW)).toBe("Like Ad: 90%-off designer handbags");
    expect(umbrellaSub("similar", data({ similar: [] }), NOW)).toBe("Nothing like Ad: 90%-off designer handbags yet");
  });

  it("reads titles, reasons and tree names", () => {
    expect(titleParts(audit("x", { subject: "Facebook post: shark on I-95", content_type: "social_post" }))).toEqual({ kind: "Post", about: "Shark on I-95", full: "Post: shark on I-95" });
    expect(titleParts(audit("x", { subject: "", headline: "Recycled hoax" })).about).toBe("Recycled hoax");
    expect(shortReason("Same website: shop.example")).toBe("Same website");
    expect(shortReason("Same picture or video")).toBe("Same picture");
    expect(shortReason("Also a news story")).toBe("Also news");
    expect(umbrellaKind("similar")).toBe("similar");
    expect(umbrellaKind("other")).toBeNull();
  });
});
