import { describe, expect, it } from "vitest";
import { SECTION_MOVE, frameAt, moveScale, moveShift, sampledCurve, sectionSpan } from "../src/lib/sectionMove";

describe("moving between HQ's sections through the sky", () => {
  it("pulls back most at the middle and is full size at both ends", () => {
    expect(moveScale(0)).toBe(1);
    expect(moveScale(1)).toBeCloseTo(1);
    expect(moveScale(0.5)).toBeCloseTo(1 - SECTION_MOVE.pullBack);
    expect(moveScale(0.25)).toBeGreaterThan(moveScale(0.5));
    expect(moveScale(-1)).toBe(1);
  });
  it("pans the screen you leave away as the next one comes in from its own side, never overlapping", () => {
    const span = sectionSpan(400);
    expect(span).toBeGreaterThan(400);
    // To the section on the right: this one goes off to the left, the next comes in from the right.
    expect(moveShift(0, 1, 400)).toEqual({ own: 0, other: span });
    expect(moveShift(1, 1, 400)).toEqual({ own: -span, other: 0 });
    // To the section on the left, the other way.
    expect(moveShift(0, -1, 400)).toEqual({ own: 0, other: -span });
    expect(moveShift(1, -1, 400)).toEqual({ own: span, other: 0 });
    for (const t of [0.1, 0.35, 0.5, 0.8]) {
      const at = moveShift(t, 1, 400);
      expect(at.other - at.own).toBeCloseTo(span);
    }
  });
  it("frames the screens only while the view is pulled back", () => {
    expect(frameAt(0)).toBe(0);
    expect(frameAt(1)).toBe(0);
    expect(frameAt(0.5)).toBe(1);
    expect(frameAt(0.07)).toBeCloseTo(0.5);
  });
  it("samples a curve from 0 to 1 for the phone's animation thread", () => {
    const c = sampledCurve(moveScale, 5);
    expect(c.inputRange).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(c.outputRange[0]).toBe(1);
    expect(c.outputRange[2]).toBeCloseTo(1 - SECTION_MOVE.pullBack);
  });
});
