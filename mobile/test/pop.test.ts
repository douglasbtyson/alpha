import { describe, expect, it } from "vitest";
import { POP, frameAt, headRect, hqAt, rowRect, scoopAt } from "../src/lib/pop";
import { STORY } from "../src/lib/story";
import { TRAVEL, type Trip } from "../src/lib/travel";

const W = 390;
const PAGE = { top: 113, h: 700 };
const trip: Trip = { to: "scoop", id: "a", side: 1, row: { x: W - TRAVEL.rowInset, y: 520 }, rowH: 40, attach: { x: TRAVEL.edge, y: PAGE.top + TRAVEL.attach }, hq: PAGE, scoop: PAGE, hqScroll: 0, at: 0 };

describe("a review popping out of its row", () => {
  it("grows from its row to where the review's screen sits", () => {
    const from = rowRect(trip, W);
    const to = headRect(PAGE, W, 120);
    expect(from).toEqual({ x: 12, y: 500, w: W - 24, h: 40 });
    expect(to).toEqual({ x: TRAVEL.edge, y: PAGE.top + POP.padTop, w: W - 2 * TRAVEL.edge, h: 120 });
    expect(headRect(PAGE, W).h).toBe(POP.headH);
    const start = frameAt(0, from, to);
    // The screen laid out in its place, drawn as the row: same middle, same size.
    expect(to.x + to.w / 2 + start.x).toBeCloseTo(from.x + from.w / 2);
    expect(to.y + to.h / 2 + start.y).toBeCloseTo(from.y + from.h / 2);
    expect(to.w * start.scaleX).toBeCloseTo(from.w);
    expect(to.h * start.scaleY).toBeCloseTo(from.h);
    expect(start.opacity).toBe(1);
    expect(frameAt(1, from, to)).toMatchObject({ x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 0 });
    // Fast out of the row: most of the way there by the middle.
    expect(Math.abs(frameAt(0.5, from, to).y)).toBeLessThan(Math.abs(start.y) / 4);
  });

  it("moves like a story's screen: same timing, and what it holds fades in last", () => {
    expect(POP.openMs).toBe(STORY.openMs);
    expect(POP.closeMs).toBe(STORY.closeMs);
    expect(scoopAt(0).opacity).toBe(0);
    expect(scoopAt(STORY.fadeFrom).opacity).toBe(0);
    expect(scoopAt(1).opacity).toBe(1);
  });

  it("pulls the list back and dims it, and it's gone once the review is there", () => {
    expect(hqAt(0)).toEqual({ scale: 1, opacity: 1 });
    expect(hqAt(1).scale).toBeCloseTo(STORY.behindScale);
    expect(hqAt(1).opacity).toBeCloseTo(POP.behind);
    const mid = hqAt(STORY.fadeFrom).opacity;
    expect(mid).toBeGreaterThan(STORY.behind - 0.01);
    expect(mid).toBeLessThan(0.5);
  });
});
