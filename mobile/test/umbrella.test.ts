import { describe, expect, it } from "vitest";
import type { RelatedAudit, RelatedAudits } from "../src/lib/types";
import { auditTime } from "../src/lib/labels";
import { shortReason, titleParts, umbrellaKind, umbrellaTopics } from "../src/lib/umbrella";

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
  it("lists each other recent audit, newest first, with when it ran and its verdict", () => {
    const list = data({ recent: [audit("a2", { subject: "Post: shark on a flooded I-95", content_type: "social_post", rating: "trustworthy", trust_score: 91 }), audit("a1"), audit("a5", { created_at: new Date(NOW - 3 * HOUR).toISOString() })] });
    const topics = umbrellaTopics("recent", list, "a1", NOW);
    // a1 stays where it is, at the top of the tree, so it isn't in the list; the order is the server's (newest first).
    expect(topics.map((t) => [t.id, t.title, t.icon, t.badge, t.tone])).toEqual([
      ["a2", "Shark on a flooded I-95", "💬", "Trustworthy · 91", "good"],
      ["a5", "90%-off designer handbags", "📣", "Untrustworthy · 8", "bad"],
    ]);
    expect(topics[0]!.meta).toBe(auditTime(new Date(NOW - HOUR).toISOString(), NOW));
    // Tapping one opens it.
    expect(topics.map((t) => t.reportId)).toEqual(["a2", "a5"]);
    // The only audit there is: an empty list.
    expect(umbrellaTopics("recent", data({ recent: [audit("a1")] }), "a1", NOW)).toEqual([]);
  });

  it("lists similar audits most alike first, with why each is alike", () => {
    const topics = umbrellaTopics("similar", data({ similar: [...data().similar, audit("a6", { disputed: true })] }), "a1", NOW);
    expect(topics.map((t) => [t.id, t.meta, t.badge])).toEqual([
      ["a3", "Same seller", "Untrustworthy · 8"],
      ["a4", "About handbag", "Untrustworthy · 8"],
      ["a6", undefined, "Untrustworthy · 8 · Disputed"],
    ]);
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
