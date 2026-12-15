import { describe, expect, it } from "vitest";
import { POP, frameAt, hqAt, pageRect, rowRect, scoopAt } from "../src/lib/pop";
import { TRAVEL, type Trip } from "../src/lib/travel";

const W = 390;
const PAGE = { top: 113, h: 700 };
const trip: Trip = { to: "scoop", id: "a", side: 1, row: { x: W - TRAVEL.rowInset, y: 520 }, rowH: 40, attach: { x: TRAVEL.edge, y: PAGE.top + TRAVEL.attach }, hq: PAGE, scoop: PAGE, hqScroll: 0, at: 0 };

describe("a review popping out of its row", () => {
  it("starts as its row and ends as the page", () => {
    const from = rowRect(trip, W);
    const to = pageRect(PAGE, W);
    expect(from).toEqual({ x: 12, y: 500, w: W - 24, h: 40 });
    const start = frameAt(0, from, to);
    // The screen laid out over the page, drawn as the row: same middle, same size.
    expect(to.x + to.w / 2 + start.x).toBeCloseTo(from.x + from.w / 2);
    expect(to.y + to.h / 2 + start.y).toBeCloseTo(from.y + from.h / 2);
    expect(to.w * start.scaleX).toBeCloseTo(from.w);
    expect(to.h * start.scaleY).toBeCloseTo(from.h);
    expect(frameAt(1, from, to)).toMatchObject({ x: 0, y: 0, scaleX: 1, scaleY: 1 });
    // It shows on the way, and has faded by either end.
    expect(start.opacity).toBe(0);
    expect(frameAt(1, from, to).opacity).toBeCloseTo(0);
    expect(frameAt(0.5, from, to).opacity).toBeCloseTo(1);
  });

  it("lifts the review's headline out of the row to its place", () => {
    const middle = (p: number) => {
      const s = scoopAt(p, trip);
      return PAGE.top + PAGE.h / 2 + s.scale * (TRAVEL.attach - PAGE.h / 2) + s.y;
    };
    expect(middle(0)).toBeCloseTo(520);
    expect(middle(1)).toBeCloseTo(PAGE.top + TRAVEL.attach);
    expect(scoopAt(0, trip)).toMatchObject({ scale: POP.small, opacity: 0 });
    const end = scoopAt(1, trip);
    expect(end.y).toBeCloseTo(0);
    expect(end.scale).toBe(1);
    expect(end.opacity).toBe(1);
    // It only ever rises.
    for (let i = 1; i <= 20; i++) expect(middle(i / 20)).toBeLessThanOrEqual(middle((i - 1) / 20) + 1e-9);
  });

  it("pulls the list back and fades it as the review comes out", () => {
    expect(hqAt(0)).toEqual({ scale: 1, opacity: 1 });
    expect(hqAt(1).scale).toBeCloseTo(POP.behindScale);
    expect(hqAt(1).opacity).toBe(0);
    expect(hqAt(0.5).opacity).toBeCloseTo(0.5);
  });
});
