import { describe, expect, it } from "vitest";
import { SECTIONS, SECTION_NAME, TRIO, beatScale, beatTrack, emptySection, floatTrack, inSection, keepSection, keptSection, knockDir, onSection, sectionForWord, sectionOf, showsFeed, nameMiddle, sectionAt, sectionWay, swipedTo, trioRoom, trioSpots, trioWidth } from "../src/lib/sections";

const product = { kind: "products" as const, content_type: "online_store", rating: "untrustworthy" as const };
const post = { kind: "posts" as const, content_type: "news_article", rating: "mostly_trustworthy" as const };
const nothing = { kind: "nothing" as const, content_type: "message", rating: "nothing_to_check" as const };

describe("HQ's sections", () => {
  it("lines them up Posts, HQ, Products, and starts on HQ", () => {
    expect(SECTIONS).toEqual(["posts", "hq", "products"]);
    expect(SECTIONS.map((s) => SECTION_NAME[s])).toEqual(["POSTS", "HQ", "PRODUCTS"]);
    expect(keptSection()).toBe("hq");
    keepSection("posts");
    expect(keptSection()).toBe("posts");
    keepSection("hq");
  });

  it("lists post reviews (and those with nothing to verify) in Posts and product reviews in Products; HQ shows the Trending feed unless it's searching", () => {
    const all = [product, post, nothing];
    expect(all.filter((s) => inSection(s, "hq"))).toEqual(all);
    expect(all.filter((s) => inSection(s, "posts"))).toEqual([post, nothing]);
    expect(all.filter((s) => inSection(s, "products"))).toEqual([product]);
    expect(all.map(sectionOf)).toEqual(["products", "posts", "posts"]);
    expect(showsFeed("hq")).toBe(true);
    expect(showsFeed("posts")).toBe(false);
    expect(sectionForWord("Media")).toBe("posts");
    expect(sectionForWord("Market")).toBe("products");
    expect(sectionForWord(null)).toBeNull();
  });

  it("tells whoever is listening when the section changes, from any page", () => {
    const heard: string[] = [];
    const stop = onSection(() => heard.push(keptSection()));
    keepSection("products");
    keepSection("products");
    keepSection("hq");
    stop();
    keepSection("posts");
    keepSection("hq");
    expect(heard).toEqual(["products", "hq"]);
  });

  it("steps from section to section, stopping at the ends", () => {
    expect(sectionAt("hq", -1)).toBe("posts");
    expect(sectionAt("hq", 1)).toBe("products");
    expect(sectionAt("posts", -1)).toBe("posts");
    expect(sectionAt("posts", 5)).toBe("products");
    expect(sectionWay("hq", "posts")).toBe(-1);
    expect(sectionWay("posts", "products")).toBe(1);
    expect(sectionWay("hq", "hq")).toBe(0);
  });

  it("says when a section has no reviews", () => {
    expect(emptySection("hq", false)).toBe("No reviews yet.");
    expect(emptySection("posts", true)).toBe("No post reviews yet.");
    expect(emptySection("products", true)).toBe("No product reviews yet.");
  });
});

describe("the trio of spheres", () => {
  it("sits side by side in the middle at rest, its name and the enlarged sphere centered in the block", () => {
    const s = trioSpots(366, 107, false);
    expect(s.k).toBe(1);
    expect(s.xs).toEqual([183 - TRIO.step, 183, 183 + TRIO.step]);
    const big = TRIO.size * TRIO.chosen;
    const top = s.nameY - TRIO.nameLine / 2;
    const bottom = s.y + big / 2;
    expect(top).toBeCloseTo(107 - bottom, 5);
    // The name clears the top of the enlarged sphere.
    expect(s.nameY + TRIO.nameLine / 2).toBeLessThan(s.y - big / 2);
  });

  it("is smaller and against the right edge while a review is in progress, inside the room the words leave", () => {
    const s = trioSpots(366, 107, true);
    expect(s.k).toBe(TRIO.busy);
    const big = TRIO.size * TRIO.chosen * TRIO.busy;
    expect(s.xs[2]! + big / 2).toBeCloseTo(366, 5);
    expect(s.xs[0]! - big / 2).toBeGreaterThanOrEqual(366 - trioRoom() - 0.001);
    expect(trioWidth(1)).toBeGreaterThan(trioWidth(TRIO.busy));
  });

  it("centers each name over its sphere, but never past the block's edges", () => {
    const rest = trioSpots(366, 107, false);
    expect(nameMiddle(1, 60, rest, 366)).toBe(183);
    const busy = trioSpots(366, 107, true);
    // The right sphere's name is wider than what's left beside it: it stops at the edge.
    const w = 100;
    expect(nameMiddle(2, w, busy, 366)).toBeCloseTo(366 - (w * TRIO.nameBusy) / 2, 5);
    expect(nameMiddle(0, 20, busy, 366)).toBe(busy.xs[0]);
  });

  it("grows and shrinks all three spheres together, as one wave, while a review is in progress", () => {
    // Each a third of a round behind the one on its left.
    expect(beatScale(0, 0.5)).toBeCloseTo(1 + TRIO.swell, 5);
    expect(beatScale(1, 0.5 + 1 / 3)).toBeCloseTo(1 + TRIO.swell, 5);
    expect(beatScale(2, 0.5 + 2 / 3)).toBeCloseTo(1 + TRIO.swell, 5);
    expect(beatScale(0, 0)).toBeCloseTo(1, 5);
    for (let n = 0; n < 60; n++) {
      const t = n / 60;
      const now = [0, 1, 2].map((i) => beatScale(i, t));
      const next = [0, 1, 2].map((i) => beatScale(i, t + 0.01));
      // None waits its turn: at any moment at least two of the three are changing size.
      expect(now.filter((v, i) => Math.abs(next[i]! - v) > 0.002).length).toBeGreaterThanOrEqual(2);
      // The wave keeps the three's size together steady, so the trio doesn't throb as a whole.
      expect(now[0]! + now[1]! + now[2]!).toBeCloseTo(3 + 1.5 * TRIO.swell, 5);
    }
    for (let i = 0; i < 3; i++) {
      const track = beatTrack(i);
      // A round joins up with the next.
      expect(track.scale[track.scale.length - 1]).toBeCloseTo(track.scale[0]!, 5);
      expect(Math.max(...track.scale)).toBeGreaterThan(1.3);
      expect(Math.min(...track.scale)).toBeLessThan(1.05);
    }
  });

  it("floats a little at rest, each out of step, and joins up", () => {
    const tracks = [0, 1, 2].map(floatTrack);
    for (const t of tracks) {
      expect(t.y[0]).toBeCloseTo(t.y[t.y.length - 1]!, 5);
      expect(Math.max(...t.y.map(Math.abs))).toBeLessThanOrEqual(TRIO.rise + 1e-9);
    }
    expect(tracks[0]!.y[5]).not.toBeCloseTo(tracks[1]!.y[5]!, 2);
  });

  it("knocks the ends outward and the middle up when jostled", () => {
    expect(knockDir(0).x).toBeLessThan(0);
    expect(knockDir(2).x).toBeGreaterThan(0);
    expect(knockDir(1)).toEqual({ x: 0, y: -1 });
  });

  it("follows a finger swiped across the spheres: left for the section on the left", () => {
    expect(swipedTo("hq", -TRIO.swipe)).toBe("posts");
    expect(swipedTo("hq", TRIO.swipe)).toBe("products");
    expect(swipedTo("hq", TRIO.swipe - 1)).toBe("hq");
    expect(swipedTo("posts", 2 * TRIO.swipe)).toBe("products");
    expect(swipedTo("posts", -200)).toBe("posts");
    // Dragged back, it goes back.
    expect(swipedTo("hq", 0)).toBe("hq");
  });
});
