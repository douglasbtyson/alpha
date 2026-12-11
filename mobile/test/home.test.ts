import { describe, expect, it } from "vitest";
import { barWordFor, barWordOf, setBarWord } from "../src/lib/barWord";
import { DEFAULT_FILTER, foldForSearch, matchesSearch, passes, searchResults } from "../src/lib/scoopFilter";
import { SCORE_BANDS, scoreBand, scoreColor, scorePaint } from "../src/lib/scoreColor";

describe("trust score colors", () => {
  it("colors the score as shown: 0-50 red, 51-70 orange, 71-85 yellow, 86-100 green", () => {
    // Claude's score is curved upward before it's shown (30 → 45, 50 → 75, 70 → 85, 90 → 95).
    const band = (score: number) => SCORE_BANDS.indexOf(scoreBand(score).band);
    expect([0, 50].map(band)).toEqual([0, 0]);
    expect([51, 70].map(band)).toEqual([1, 1]);
    expect([71, 85].map(band)).toEqual([2, 2]);
    expect([86, 100].map(band)).toEqual([3, 3]);
    // Claude's 30 shows as 45 (red), 40 as 60 (orange), 60 as 80 (yellow), 80 as 90 (green).
    expect(scoreColor(30, "questionable", false)).toMatch(/^#/);
    const [red, orange, yellow, green] = SCORE_BANDS.map((b) => b.light);
    const within = (c: string | null, pair: [string, string]) => {
      const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const [a, b, x] = [n(pair[0]), n(pair[1]), n(c!)];
      return x.every((v, i) => v >= Math.min(a[i]!, b[i]!) && v <= Math.max(a[i]!, b[i]!));
    };
    expect(within(scoreColor(30, "questionable", false), red!)).toBe(true);
    expect(within(scoreColor(40, "questionable", false), orange!)).toBe(true);
    expect(within(scoreColor(60, "mixed", false), yellow!)).toBe(true);
    expect(within(scoreColor(80, "trustworthy", false), green!)).toBe(true);
  });

  it("shades each band from its deeper shade at the bottom to its brighter one at the top", () => {
    expect(scoreBand(0).at).toBe(0);
    expect(scoreBand(50).at).toBe(1);
    expect(scoreBand(51).at).toBe(0);
    expect(scoreBand(100).at).toBe(1);
    // Claude's 0 is the red band's deepest shade, its 100 the green band's brightest.
    expect(scoreColor(0, "untrustworthy", false)).toBe(SCORE_BANDS[0]!.light[0]);
    expect(scoreColor(100, "trustworthy", true)).toBe(SCORE_BANDS[3]!.dark[1]);
    expect(scoreColor(10, "untrustworthy", false)).not.toBe(scoreColor(30, "untrustworthy", false));
  });

  it("stays gray when there's nothing to verify or it couldn't be verified", () => {
    expect(scoreColor(50, "nothing_to_check", false)).toBeNull();
    expect(scoreColor(50, "unverifiable", false)).toBeNull();
    const c = { isDark: false, surface: "#ffffff", tone: { neutral: "#64748b" }, toneSoft: { neutral: "#eef1f5" } } as unknown as Parameters<typeof scorePaint>[2];
    expect(scorePaint(50, "unverifiable", c)).toEqual({ color: "#64748b", soft: "#eef1f5" });
    expect(scorePaint(10, "untrustworthy", c).soft).toMatch(/^#/);
  });
});

describe("My HQ's filters", () => {
  const product = { kind: "products" as const, content_type: "online_store", rating: "untrustworthy" as const, trust_score: 12 };
  const post = { kind: "posts" as const, content_type: "news_article", rating: "mostly_trustworthy" as const, trust_score: 72 };
  const nothing = { kind: "nothing" as const, content_type: "message", rating: "nothing_to_check" as const, trust_score: 50 };

  it("starts with Products and Posts checked and Score 70+ unchecked, showing every scoop", () => {
    expect(DEFAULT_FILTER).toEqual({ products: true, posts: true, high: false });
    expect([product, post, nothing].filter((s) => passes(s, DEFAULT_FILTER))).toHaveLength(3);
  });

  it("hides product or post scoops when their box is unchecked", () => {
    expect([product, post, nothing].filter((s) => passes(s, { ...DEFAULT_FILTER, products: false }))).toEqual([post]);
    expect([product, post, nothing].filter((s) => passes(s, { ...DEFAULT_FILTER, posts: false }))).toEqual([product]);
  });

  it("keeps only scores of 70 or more as shown with Score 70+", () => {
    // Claude's 72 shows as 86; its 12 as 18; Claude's 47 shows as 71 and its 46 as 69.
    const high = { ...DEFAULT_FILTER, high: true };
    expect([product, post, nothing].filter((s) => passes(s, high))).toEqual([post]);
    expect(passes({ ...post, trust_score: 47 }, high)).toBe(true);
    expect(passes({ ...post, trust_score: 46 }, high)).toBe(false);
  });
});

describe("the title bar's Media or Market", () => {
  it("says Media on a post scoop and Market on a product scoop, and keeps the logo otherwise", () => {
    expect(barWordFor("posts")).toBe("Media");
    expect(barWordFor("products")).toBe("Market");
    expect(barWordFor("nothing")).toBeNull();
    expect(barWordFor(null)).toBeNull();
  });

  it("is kept by screen until it's taken away", () => {
    setBarWord("scoop-1", "Market");
    expect(barWordOf("scoop-1")).toBe("Market");
    expect(barWordOf("scoop-2")).toBeNull();
    setBarWord("scoop-1", "Media");
    expect(barWordOf("scoop-1")).toBe("Media");
    setBarWord("scoop-1", null);
    expect(barWordOf("scoop-1")).toBeNull();
  });
});

describe("My HQ's search box", () => {
  // Local time, as My HQ shows it: "12/09 5:34pm".
  const at = (d: number, h: number) => new Date(2026, 11, d, h, 34).toISOString();
  const scoop = (id: string, subject: string, created_at: string, extra: Record<string, unknown> = {}) => ({
    id,
    subject,
    headline: "Recycled hoax: the photo is from 2011",
    platform: "Facebook",
    content_type: "social_post",
    created_at,
    ...extra,
  });

  it("finds every word typed in the title, headline, site or date, whatever the case or accents", () => {
    const s = scoop("a", "Shark on Flooded I-95", at(9, 17));
    expect(matchesSearch(s, "shark")).toBe(true);
    expect(matchesSearch(s, "SHARK i-95")).toBe(true);
    expect(matchesSearch(s, "facebook 2011")).toBe(true);
    expect(matchesSearch(s, "12/09")).toBe(true);
    expect(matchesSearch(s, "5:34pm")).toBe(true);
    expect(matchesSearch(s, "shark tiktok")).toBe(false);
    expect(matchesSearch(s, "   ")).toBe(true);
    expect(matchesSearch(scoop("b", "Crème Brûlée Recall", at(9, 8)), "creme brulee")).toBe(true);
    expect(foldForSearch("Café")).toBe("cafe");
    // An older scoop with no title is found by the title made from its headline.
    expect(matchesSearch(scoop("c", "", at(1, 9), { headline: "Mostly accurate: Dallas airport iPad theft" }), "dallas ipad")).toBe(true);
  });

  it("lists what the server found and what's already listed, each once, newest first, only if it matches", () => {
    const old = scoop("old", "Shark Photo From 2011", at(1, 9));
    const recent = scoop("new", "Shark on Flooded I-95", at(9, 17));
    const other = scoop("x", "90%-Off Designer Handbags", at(8, 12));
    expect(searchResults([recent, other], null, "shark").map((r) => r.id)).toEqual(["new"]);
    expect(searchResults([recent, other], [old, recent], "shark").map((r) => r.id)).toEqual(["new", "old"]);
    // A server from before search sends its newest scoops whatever was typed: they're still matched here.
    expect(searchResults([recent], [other, recent], "shark").map((r) => r.id)).toEqual(["new"]);
  });
});
