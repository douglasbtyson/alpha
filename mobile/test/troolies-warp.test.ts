import { describe, expect, it } from "vitest";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { SCORE, almost, answer, lockIn, startRun, stopDone, warpClose, warpPoints, warpReach } from "../src/lib/troolies/game";
import { LINES } from "../src/lib/troolies/lines";
import { EMPTY, readProgress, withOpen } from "../src/lib/troolies/progress";
import { NEAR_AT, nearness, pointsPerYear, startYear } from "../src/lib/troolies/space";
import { ERA, ERAS, erasOn, warpCall, warpLeft, warpShot, yearShut, yearsFree, yearsOpen } from "../src/lib/troolies/warp";

const warps = BUILT_IN.warps;
const dial = { from: 1900, to: 2020, year: 1950 };

describe("a Time Warp's two shots", () => {
  it("say which way the real year is, and whether it's a long way", () => {
    expect(warpCall(1930, dial)).toEqual({ later: true, way: false });
    expect(warpCall(1980, dial)).toEqual({ later: false, way: false });
    expect(warpCall(1901, dial)).toEqual({ later: true, way: true });
    expect(warpCall(2010, dial)).toEqual({ later: false, way: true });
    // "Way" is where a year is worth nothing at all.
    for (const w of warps)
      for (const said of [w.from, w.to, w.year - 20, w.year + 20]) {
        const span = w.to - w.from;
        if (said >= w.from && said <= w.to && warpCall(said, w).way) expect(warpPoints(said - w.year, span), w.id).toBe(0);
      }
  });
  it("leave only what's past the stretch the first one ruled out, with the real year always in it", () => {
    expect(yearsOpen(dial, null)).toEqual([1900, 2020]);
    expect(yearsOpen(dial, 1920)).toEqual([1928, 2020]);
    expect(yearsOpen(dial, 1990)).toEqual([1900, 1982]);
    for (const w of warps)
      for (let said = w.from; said <= w.to; said++) {
        if (warpClose(said - w.year, w.to - w.from)) continue;
        const [lo, hi] = yearsOpen(w, said);
        expect(lo <= w.year && w.year <= hi, `${w.id} ${said}`).toBe(true);
        expect(said < lo || said > hi, `${w.id} ${said}`).toBe(true);
        expect(lo >= w.from && hi <= w.to, `${w.id} ${said}`).toBe(true);
      }
  });
  it("stay on a first year that's out, with nothing to lock in until they're moved from there", () => {
    expect([yearsFree(dial, null), yearsFree(dial, 1920), yearsFree(dial, 1990)]).toEqual([[1900, 2020], [1920, 2020], [1900, 1990]]);
    expect([1920, 1927, 1927.6, 1928, 2020].map((y) => yearShut(dial, 1920, y))).toEqual([true, true, false, false, false]);
    for (const w of warps)
      for (let said = w.from; said <= w.to; said++) {
        expect(yearShut(w, null, said)).toBe(false);
        if (warpClose(said - w.year, w.to - w.from)) continue;
        expect(yearShut(w, said, said), `${w.id} ${said}`).toBe(true);
        // One step the right way, and it's where what's open begins.
        const [lo, hi] = yearsOpen(w, said);
        expect(yearShut(w, said, said < w.year ? lo : hi), `${w.id} ${said}`).toBe(false);
      }
  });
  it("pay half the second time, and never anything for a year that's out", () => {
    expect([warpPoints(0, 60), warpPoints(0, 60, 2)]).toEqual([SCORE.warpExact, SCORE.warpExact / 2]);
    for (const off of [1, 3, 5]) expect(Math.abs(warpPoints(off, 60, 2) - warpPoints(off, 60) / 2)).toBeLessThanOrEqual(5);
    // The best a second shot can do is less than any hit at all with the first.
    for (const w of warps) {
      const span = w.to - w.from;
      expect(warpPoints(warpReach(span), span), w.id).toBeGreaterThan(warpPoints(1, span, 2));
    }
  });
  it("aren't won by going by the middle alone", () => {
    // Halfway along the dial, then halfway along what's left: what somebody with no idea at all would do.
    const wins = warps.filter((w) => {
      const span = w.to - w.from;
      const first = Math.round((w.from + w.to) / 2);
      if (warpClose(first - w.year, span)) return true;
      const [lo, hi] = yearsOpen(w, first);
      return warpClose(Math.round((lo + hi) / 2) - w.year, span);
    }).length;
    expect(wins / warps.length).toBeGreaterThan(0.25);
    expect(wins / warps.length).toBeLessThan(0.5);
  });
  it("pick up where they were: a year that was locked in is spent, whatever had been shown of it", () => {
    expect(warpLeft([], dial)).toEqual({ missed: null, settled: null });
    expect(warpLeft([1955], dial)).toEqual({ missed: null, settled: 1955 });
    expect(warpLeft([1920], dial)).toEqual({ missed: 1920, settled: null });
    expect(warpLeft([1920, 1950], dial)).toEqual({ missed: 1920, settled: 1950 });
    expect(warpLeft([1920, 2000], dial)).toEqual({ missed: 1920, settled: 2000 });
    // (A year that isn't on the dial, from some older story's: the nearest one that is.)
    expect(warpLeft([1700, 2400], dial)).toEqual({ missed: 1900, settled: 2020 });
    expect([warpShot(null), warpShot(1920)]).toEqual([1, 2]);
    const w = warps[0]!;
    const run = startRun("daily", "2027-01-05", [w, BUILT_IN.claims[0]!], null, [], 1);
    const half = lockIn(run, w.from);
    const back = readProgress(JSON.stringify(withOpen(EMPTY, half))).open.daily!;
    expect(warpLeft(back.locked, w)).toEqual({ missed: w.from, settled: null });
    expect(stopDone(answer(half, true, 100).run, { ok: true, points: 100, off: 1 }).locked).toEqual([]);
    // Next to nothing off on the second shot, and its light only flickers.
    expect(almost(half, warpReach(w.to - w.from) + 1)).toBe(true);
  });
  it("have a few words for each way, none of them about what the real year was like", () => {
    const all = [LINES.later, LINES.wayLater, LINES.earlier, LINES.wayEarlier];
    for (const l of all) {
      expect(l.length).toBeGreaterThanOrEqual(5);
      expect(l.filter((s) => s.length > 28 || !/[.!?]$/.test(s) || /\d/.test(s))).toEqual([]);
    }
    const said = all.flat();
    expect(new Set(said).size).toBe(said.length);
  });
});

describe("what flies past in a Time Warp", () => {
  it("is in order, each thing once, over the whole of every dial", () => {
    expect(ERAS.map(([y]) => y)).toEqual([...ERAS.map(([y]) => y)].sort((a, b) => a - b));
    expect(new Set(ERAS.map(([, e]) => e)).size).toBe(ERAS.length);
    for (const w of warps) {
      const on = erasOn(w);
      expect(on.length, w.id).toBeGreaterThanOrEqual(4);
      expect(on.length, w.id).toBeLessThanOrEqual(11);
      expect(on.every((e) => e.year >= w.from && e.year <= w.to), w.id).toBe(true);
      for (let i = 1; i < on.length; i++) expect(on[i]!.year - on[i - 1]!.year, w.id).toBeGreaterThanOrEqual((w.to - w.from) * ERA.apart);
    }
  });
  it("is never the story's own emoji, or one that belongs to how it went", () => {
    for (const w of warps) expect(erasOn(w).filter((e) => e.emoji === w.emoji || w.props?.includes(e.emoji)), w.id).toEqual([]);
  });
  it("goes past over or under the year, clear of its figures in its own year, and grows as it comes", () => {
    const own = nearness(ERA.own);
    for (const way of ERA.ways) expect(Math.abs(Math.sin((way * Math.PI) / 180)) * ERA.wall * own - (ERA.size * own) / 2).toBeGreaterThan(34);
    expect(ERA.size * own).toBeGreaterThan(28);
    expect(ERA.size * own).toBeLessThan(48);
    const sizes = NEAR_AT.map((p) => nearness(p));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });
  it("doesn't start with the answer in view", () => {
    // (The dial never starts within reach of the year, so it never starts where that year's own thing is up close.)
    for (const w of warps) {
      const span = w.to - w.from;
      const at = startYear(w.from, w.to, w.year, warpReach(span), 7);
      expect(warpClose(at - w.year, span), w.id).toBe(false);
      expect(pointsPerYear(w.from, w.to)).toBeGreaterThan(4);
    }
  });
});
