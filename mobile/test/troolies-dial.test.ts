import { describe, expect, it } from "vitest";
import { openOf } from "../src/lib/troolies/ballpark";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { HELD, carriedOn, goneAfter, heldMs } from "../src/lib/troolies/dial";

describe("an arrow held down on a dial", () => {
  it("crosses the whole dial in the same time, however long the dial is", () => {
    for (const long of [26, 100, 270, 9]) {
      expect(heldMs(long, long)).toBeCloseTo(HELD.across, 6);
      expect(goneAfter(HELD.across, long)).toBeCloseTo(long, 6);
    }
  });

  it("sets off the same way near the end as anywhere, and only gets there sooner", () => {
    for (const left of [100, 60, 25, 2]) expect(goneAfter(heldMs(left, 100), 100)).toBeCloseTo(left, 6);
    expect(heldMs(25, 100)).toBeLessThan(HELD.across / 2);
    expect(heldMs(0, 100)).toBe(1);
  });

  it("moves at once, goes a little way in half a second, and most of it in two and a half", () => {
    for (const w of BUILT_IN.warps) {
      const span = w.to - w.from;
      expect(goneAfter(250, span), w.id).toBeGreaterThan(0.5);
      expect(goneAfter(500, span) / span).toBeLessThan(0.08);
      expect(goneAfter(2500, span) / span).toBeGreaterThan(0.7);
    }
  });

  it("multiplies a Ballpark's number by less than four in the first half second", () => {
    for (const g of BUILT_IN.guesses) {
      const [lo, hi] = openOf(g, null);
      expect(10 ** goneAfter(500, hi - lo), g.id).toBeLessThan(4);
    }
  });

  it("carries on a little as the finger lifts: further the faster it went, and never far", () => {
    const at = [0, 300, 1000, 2000, 3000, 9000].map((ms) => carriedOn(ms, 100));
    for (let i = 1; i < 5; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
    expect(at[0]).toBeLessThan(1);
    expect(at[4]).toBeLessThan(5);
    expect(at[5]).toBe(at[4]);
  });
});
