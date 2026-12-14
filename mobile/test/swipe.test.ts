import { describe, expect, it } from "vitest";
import { SWIPE, TRAVEL, fromEdge, sectionSwipe, swipeCommits, swipeMs, swipeProgress, swipeStarts, swipeTakes } from "../src/lib/travel";

describe("swiping away from a review", () => {
  it("starts at either side edge, not in the middle (where a drag turns the tree)", () => {
    expect(fromEdge(5, 390)).toBe(1);
    expect(fromEdge(385, 390)).toBe(-1);
    expect(fromEdge(195, 390)).toBeNull();
    expect(fromEdge(Number.NaN, 390)).toBeNull();
  });
  it("needs a drag across, inward", () => {
    expect(swipeStarts(20, 3, 1)).toBe(true);
    expect(swipeStarts(-20, 3, 1)).toBe(false);
    expect(swipeStarts(-20, 3, -1)).toBe(true);
    expect(swipeStarts(12, 30, 1)).toBe(false);
  });
  it("is taken from the middle of the page too, once the drag has turned the tree a way or when it's quick", () => {
    // From an edge: as soon as it goes across.
    expect(swipeTakes(5, 20, 3, 0.1, 390)).toBe(1);
    expect(swipeTakes(385, -20, 3, -0.1, 390)).toBe(-1);
    // In the middle: a short, slow drag turns the tree; a long one, or a quick one, leaves, either way across.
    expect(swipeTakes(195, 40, 3, 0.1, 390)).toBeNull();
    expect(swipeTakes(195, SWIPE.takeover + 5, 10, 0.1, 390)).toBe(1);
    expect(swipeTakes(195, -(SWIPE.takeover + 5), 10, -0.1, 390)).toBe(-1);
    expect(swipeTakes(195, -30, 4, -1.2, 390)).toBe(-1);
    // Mostly up or down: the page scrolls.
    expect(swipeTakes(195, 95, 120, 0.2, 390)).toBeNull();
    expect(swipeTakes(195, 30, 40, 1.2, 390)).toBeNull();
    expect(swipeTakes(Number.NaN, 0, 0, 0, 390)).toBeNull();
  });
  it("follows the finger, whichever edge it came from", () => {
    expect(swipeProgress(0, 1, 390)).toBe(0);
    expect(swipeProgress(390 * SWIPE.across * 0.5, 1, 390)).toBeCloseTo(0.5);
    expect(swipeProgress(-390 * SWIPE.across * 0.5, -1, 390)).toBeCloseTo(0.5);
    expect(swipeProgress(-50, 1, 390)).toBe(0);
    expect(swipeProgress(2000, 1, 390)).toBeLessThan(1);
  });
  it("carries on to HQ when let go far enough or with a flick, and comes back otherwise", () => {
    expect(swipeCommits(0.1, 0, 1)).toBe(false);
    expect(swipeCommits(0.4, 0, 1)).toBe(true);
    expect(swipeCommits(0.1, 0.8, 1)).toBe(true);
    expect(swipeCommits(0.1, -0.8, -1)).toBe(true);
    // Flicked back the way it came: it comes back.
    expect(swipeCommits(0.6, -0.8, 1)).toBe(false);
  });
  it("finishes in what's left of the move's time, never in a blink", () => {
    expect(swipeMs(1)).toBe(TRAVEL.ms);
    expect(swipeMs(0.5)).toBe(TRAVEL.ms / 2);
    expect(swipeMs(0.01)).toBe(SWIPE.minMs);
  });
});

describe("swiping across HQ", () => {
  it("goes to the section on the side the swipe comes from", () => {
    expect(sectionSwipe(-80, 5)).toBe(1);
    expect(sectionSwipe(80, 5)).toBe(-1);
    expect(sectionSwipe(30, 0)).toBe(0);
    expect(sectionSwipe(80, 60)).toBe(0);
  });
});
