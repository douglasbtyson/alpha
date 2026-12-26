import { describe, expect, it } from "vitest";
import { lineWidth } from "../src/lib/troolies/layout";
import { STUNTS, stuntMs } from "../src/lib/troolies/stunts";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";

describe("the pictures in My Sky come alive", () => {
  it("each with a stunt of its own, over before anybody waits for it", () => {
    for (const t of TOPIC_IDS) {
      expect(stuntMs(STUNTS[t]), t).toBeGreaterThan(600);
      expect(stuntMs(STUNTS[t]), t).toBeLessThan(1700);
    }
  });

  it("and stays near its place, and ends in it", () => {
    for (const t of TOPIC_IDS) {
      const { does, even } = STUNTS[t];
      for (const [ms, to] of does) {
        expect(ms, t).toBeGreaterThan(0);
        expect(Math.hypot(to.x ?? 0, to.y ?? 0), t).toBeLessThan(0.66);
        // (Nothing is ever flattened to nothing.)
        expect(Math.min(to.wide ?? 1, to.tall ?? 1), t).toBeGreaterThan(0.05);
      }
      // One even move has no spring at its end: it has to come back by itself.
      if (even) {
        const [, end] = does[does.length - 1]!;
        expect(Math.hypot(end.x ?? 0, end.y ?? 0), t).toBeLessThan(1e-9);
        expect((end.turn ?? 0) % 1, t).toBeCloseTo(0);
      }
    }
  });

  it("the rocket loops nose first, the way it's headed", () => {
    const loop = STUNTS.space.does.filter(([, to]) => to.turn);
    const [, first] = loop[0]!;
    expect(first.x!).toBeGreaterThan(0);
    expect(first.y!).toBeLessThan(0);
    // Each step goes where its nose points then, halfway between how it's turned before and after.
    loop.slice(1).forEach(([, to], i) => {
      const was = loop[i]![1];
      const nose = Math.atan2(-0.848, 0.53) + (to.turn! + was.turn!) * Math.PI;
      const went = Math.atan2(to.y! - was.y!, to.x! - was.x!);
      expect(Math.cos(nose - went)).toBeCloseTo(1, 5);
    });
  });

  it("with two words for each, all different, that fit over the picture", () => {
    const all = TOPIC_IDS.flatMap((t) => [...STUNTS[t].cries]);
    expect(new Set(all).size).toBe(all.length);
    for (const c of all) {
      expect(c, c).toMatch(/^[A-Z’ -]+[.!?…]$/);
      expect(lineWidth(c), c).toBeLessThan(14);
    }
  });

  it("and what comes out of it is gone soon after", () => {
    for (const t of TOPIC_IDS) for (const s of STUNTS[t].sparks ?? []) expect(s.at + s.ms, t).toBeLessThan(stuntMs(STUNTS[t]) + 800);
  });
});
