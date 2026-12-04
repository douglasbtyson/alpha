import { describe, expect, it } from "vitest";
import type { RelatedAudit, RelatedAudits } from "../src/lib/types";
import { shortReason, titleParts, umbrellaHint, umbrellaKind, umbrellaTopics } from "../src/lib/umbrella";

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
  it("makes each other recent audit a branch, leaving out the one you're on", () => {
    const topics = umbrellaTopics("recent", data(), "a1", NOW);
    // a1 stays where it is, at the top of the tree, so it isn't one of the branches.
    expect(topics.map((t) => [t.id, t.title, t.icon, t.badge, t.tone])).toEqual([["a2", "Shark on a flooded I-95", "💬", "Trustworthy", "good"]]);
    // Every branch links to its audit.
    expect(topics[0]!.reportId).toBe("a2");
    expect(topics[0]!.note).toBe("Audited 1 hr ago");
    expect(topics[0]!.detail).toBe("Likely scam store: weeks-old site");
    expect(topics[0]!.leaves[0]!.title).toBe("Trustworthy · 91 · Post");
    // The only audit there is: no branches.
    expect(umbrellaTopics("recent", data({ recent: [audit("a1")] }), "a1", NOW)).toEqual([]);
  });

  it("shows why each similar audit is alike, short on the card and in full when open", () => {
    const topics = umbrellaTopics("similar", data(), "a1", NOW);
    expect(topics.map((t) => [t.id, t.badge])).toEqual([
      ["a3", "Same seller"],
      ["a4", "About handbag"],
    ]);
    expect(topics[0]!.leaves.map((l) => l.title)).toEqual(["Untrustworthy · 8 · Ad", "Don't buy: the store is weeks old.", "Same seller: Luxe Bags Outlet", "Also an ad"]);
  });

  it("says what each parent's audits are", () => {
    // No counts.
    expect(umbrellaHint("recent", data(), NOW)).toBe("From the last 24 hours");
    expect(umbrellaHint("recent", data({ recent_since: new Date(NOW - 50 * HOUR).toISOString() }), NOW)).toBe("The newest audits");
    expect(umbrellaHint("similar", data(), NOW)).toBe("Audits like this one");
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
