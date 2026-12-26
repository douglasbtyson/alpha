import { describe, expect, it } from "vitest";
import { SCORE, startRun, type Mark, type Run } from "../src/lib/troolies/game";
import { LANDINGS, landingLine, nthOf, waysOf } from "../src/lib/troolies/landings";

type Lit = Run["lit"];
const KINDS = ["claim", "claim", "warp", "claim", "trio", "claim", "guess", "boss"] as const;
/** A flight landed: which stops were wrong, how many lights are on, and anything else about it. */
const flown = (wrong: number[], lights: number, more: Partial<Run> = {}, hits = 3): Run => ({
  ...startRun("daily", "2027-01-05", []),
  lit: [lights > 0, lights > 1, lights > 2] as Lit,
  marks: KINDS.map((kind, i): Mark => ({ id: `s${i}`, kind, ok: !wrong.includes(i), points: 0, ...(kind === "boss" ? { hits: wrong.includes(i) ? 1 : hits } : kind === "warp" ? { off: 3 } : {}) })),
  ...more,
});

describe("what's said as a flight lands", () => {
  it("is true of that very flight", () => {
    expect(waysOf(flown([], 3))).toEqual(["perfect"]);
    expect(waysOf(flown([], 3, {}, SCORE.bossAsks - 1))).toEqual(["almost"]);
    // (The bomb thrown before the last question: nothing was wrong, only not asked.)
    const short = flown([], 3, {}, SCORE.bossAsks - 1);
    expect(waysOf({ ...short, marks: short.marks.map((m) => (m.kind === "boss" ? { ...m, early: true as const } : m)) })).toEqual(["early"]);
    expect(waysOf(flown([3], 3))).toEqual(["one"]);
    expect(waysOf(flown([0], 2))).toEqual(["shaky"]);
    expect(waysOf(flown([7], 2))).toEqual(["big"]);
    expect(waysOf(flown([1, 3], 3))).toEqual(["three"]);
    expect(waysOf(flown([1, 3, 4], 2))).toEqual(["two"]);
    expect(waysOf(flown([1, 3, 4, 5], 1))).toEqual(["bumpy"]);
    // In the dark, that's what there is to say, whatever else went on.
    expect(waysOf(flown([1, 3, 4, 5, 7], 0, { starred: [1] }))).toEqual(["dark"]);
  });
  it("tells of the star, of Oo's bluffs, and of an exact year", () => {
    const bluff = { tips: [{ at: 3, bluff: true }], asked: [3] };
    expect(waysOf(flown([1, 4], 2, { starred: [1] }))).toEqual(["burned"]);
    expect(waysOf(flown([3], 3, { starred: [3] }))).toEqual(["one", "burned"]);
    expect(waysOf(flown([1, 4], 2, { starred: [3] }))).toEqual(["paid"]);
    expect(waysOf(flown([3, 4], 2, bluff))).toEqual(["fooled"]);
    expect(waysOf(flown([1, 4], 2, bluff))).toEqual(["onto"]);
    // Asked, and told the truth: nothing to tell. Nor of a bluff nobody asked for.
    expect(waysOf(flown([1, 4], 2, { tips: [{ at: 3, bluff: false }], asked: [3] }))).toEqual(["two"]);
    expect(waysOf(flown([1, 4], 2, { ...bluff, asked: [] }))).toEqual(["two"]);
    // "You sure?": talked out of a right answer, or not. (Switching to the right one, or sticking to a wrong one, says it on its card.)
    const asked = (stuck: boolean, wrong: number[]) => {
      const run = flown(wrong, 2);
      return waysOf({ ...run, marks: run.marks.map((m, i) => (i === 3 ? { ...m, stuck } : m)) });
    };
    expect(asked(false, [3])).toEqual(["one", "folded"]);
    expect(asked(true, [1, 4])).toEqual(["unmoved"]);
    expect(asked(false, [1, 4])).toEqual(["two"]);
    expect(asked(true, [3])).toEqual(["one"]);
    const year = flown([1, 4], 2);
    expect(waysOf({ ...year, marks: year.marks.map((m) => (m.kind === "warp" ? { ...m, off: 0 } : m)) })).toEqual(["year"]);
  });
  it("notices what you did with what's different that day", () => {
    const tips = [1, 3, 5].map((at) => ({ at, bluff: false }));
    const bosses = (wrong: number[]) => {
      const run = flown(wrong, 2, { planet: "jupiter" });
      return { ...run, marks: run.marks.map((m, i): Mark => (i === 3 ? { ...m, kind: "boss", hits: m.ok ? 3 : 1 } : m)) };
    };
    const warps = (wrong: number[]) => {
      const run = flown(wrong, 2, { planet: "mercury" });
      return { ...run, marks: run.marks.map((m, i): Mark => (i === 4 ? { ...m, kind: "warp", off: 3 } : m)) };
    };
    expect(waysOf(flown([0, 4], 2, { planet: "saturn", starred: [1, 3] }))).toEqual(["both"]);
    expect(waysOf(flown([1, 4], 2, { planet: "saturn", starred: [1, 3] }))).toEqual(["burned"]);
    expect(waysOf(flown([0, 4], 2, { planet: "saturn", starred: [1] }))).toEqual(["paid"]);
    expect(waysOf(bosses([0, 1]))).toEqual(["twice"]);
    expect(waysOf(bosses([0, 3]))).toEqual(["two"]);
    expect(waysOf(warps([0, 1]))).toEqual(["clock"]);
    expect(waysOf(warps([0, 4]))).toEqual(["two"]);
    expect(waysOf(flown([0, 1], 3, { planet: "moon" }))).toEqual(["dawn"]);
    expect(waysOf(flown([0, 1], 2, { planet: "moon" }))).toEqual(["two"]);
    expect(waysOf(flown([0, 4], 2, { planet: "sun", tips, asked: [1, 3] }))).toEqual(["chatty"]);
    expect(waysOf(flown([0, 4], 2, { planet: "sun", tips, asked: [1] }))).toEqual(["two"]);
    expect(waysOf(flown([0, 4], 2, { planet: "mars", tips }))).toEqual(["unasked"]);
    expect(waysOf(flown([0, 4], 2, { planet: "mars", tips, asked: [1] }))).toEqual(["two"]);
    expect(waysOf(flown([0, 4], 2, { planet: "venus", tips }))).toEqual(["untold"]);
    // On a day with nothing to ask it, there's nothing to say of that; nor on a free flight there, on any other day.
    expect(waysOf(flown([0, 4], 2, { planet: "mars", tips, mode: "free" }))).toEqual(["two"]);
    expect(waysOf(flown([0, 4], 2, { planet: "mars" }))).toEqual(["two"]);
    // It takes turns with whatever else there is to tell, and a perfect flight, or a dark one, has the floor.
    expect(waysOf(flown([3], 2, { planet: "mars", tips }))).toEqual(["one", "unasked"]);
    expect(waysOf(flown([0, 4], 2, { planet: "mars", tips, starred: [1] }))).toEqual(["unasked", "paid"]);
    expect(waysOf(flown([], 3, { planet: "mars", tips }))).toEqual(["perfect"]);
    expect(waysOf(flown([0, 1, 3, 4], 0, { planet: "mars", tips }))).toEqual(["dark"]);
  });
  it("says nothing twice within days: a flight that goes the same way has another line", () => {
    for (const run of [flown([], 3), flown([3], 3), flown([1, 3, 4], 2), flown([1, 3, 4, 5], 1), flown([1, 2, 3, 4], 0)]) {
      const lines = Array.from({ length: 40 }, (_, i) => landingLine(run, i + 1));
      for (let i = 0; i + 5 <= lines.length; i++) expect(new Set(lines.slice(i, i + 5)).size).toBe(5);
    }
  });
  it("has lines that fit two rows of a small phone, and nothing said in two places", () => {
    const all = Object.values(LANDINGS).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const s of all) {
      expect(s.length, s).toBeLessThanOrEqual(54);
      expect(s, s).not.toMatch(/['"—]/);
    }
  });
  it("counts perfect flights in words", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(nthOf)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "103rd", "111th"]);
  });
});
