import { describe, expect, it } from "vitest";
import { RECENT, recentCount, recentReviews, recentShown, recentWindowHeight } from "../src/lib/recent";
import type { RecordSummary } from "../src/lib/types";

const NOW = Date.parse("2026-12-16T12:00:00Z");
const at = (id: string, hoursAgo: number) => ({ id, created_at: new Date(NOW - hoursAgo * 3_600_000).toISOString() }) as RecordSummary;

describe("Recent Reviews on HQ", () => {
  it("lists the reviews of the last 48 hours, newest first", () => {
    const list = [at("old", 49), at("b", 5), at("edge", 48), at("a", 1), { id: "bad", created_at: "?" } as RecordSummary];
    expect(recentReviews(list, NOW).map((r) => r.id)).toEqual(["a", "b", "edge"]);
    expect(recentReviews(null, NOW)).toEqual([]);
  });

  it("leaves out reviews with nothing to verify: the gray rows", () => {
    const list = [at("post", 1), { ...at("gray", 2), kind: "nothing" } as RecordSummary, { ...at("older-gray", 3), rating: "nothing_to_check" } as RecordSummary, { ...at("product", 4), kind: "products" } as RecordSummary];
    expect(recentReviews(list, NOW).map((r) => r.id)).toEqual(["post", "product"]);
  });

  it("lists 10 at most", () => {
    const many = Array.from({ length: 14 }, (_, i) => at(`r${i}`, i));
    const got = recentReviews(many, NOW);
    expect(got).toHaveLength(RECENT.most);
    expect(got[0]!.id).toBe("r0");
  });

  it("shows three rows at a time: the window is no taller with more", () => {
    expect(recentWindowHeight(0, 38, 10)).toBe(0);
    expect(recentWindowHeight(2, 38, 10)).toBe(2 * 38 + 10 + 10);
    expect(recentWindowHeight(3, 38, 10)).toBe(3 * 38 + 2 * 10 + 10);
    const full = recentWindowHeight(4, 38, 10);
    expect(recentWindowHeight(10, 38, 10)).toBe(full);
    // A good part of the fourth row shows, cut off, so it's plain there's more; never the whole row.
    expect(full).toBeGreaterThan(3 * 38 + 3 * 10 + 38 / 3);
    expect(full).toBeLessThan(3 * 38 + 3 * 10 + 38 * 0.6);
  });

  it("says which rows are in the window, and whether there are more above and below", () => {
    expect(recentShown(7, 0, 38, 10)).toEqual({ from: 1, to: 3, above: false, below: true });
    expect(recentShown(7, 96, 38, 10)).toEqual({ from: 3, to: 5, above: true, below: true });
    // Scrolled to the end, and past it (the iPhone's bounce).
    expect(recentShown(7, 4 * 48, 38, 10)).toEqual({ from: 5, to: 7, above: true, below: false });
    expect(recentShown(7, 900, 38, 10)).toEqual({ from: 5, to: 7, above: true, below: false });
    expect(recentShown(7, -30, 38, 10).from).toBe(1);
    expect(recentShown(3, 0, 38, 10)).toEqual({ from: 1, to: 3, above: false, below: false });
    expect(recentCount(7, recentShown(7, 0, 38, 10))).toBe("1\u20133 of 7");
  });
});
