import { describe, expect, it } from "vitest";
import { BUILT_IN, storiesOf } from "../src/lib/troolies/deck";
import { FIGURES, drawnTo, drewOn, saidOf, starsIn, type Bit, type Point } from "../src/lib/troolies/figures";
import type { Met } from "../src/lib/troolies/flight";
import { EMPTY, afterStop, withHeard } from "../src/lib/troolies/progress";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Claim } from "../src/lib/troolies/types";

const sizeOf = (topic: string) => storiesOf(BUILT_IN).filter((s) => s.topic === topic).length;
const long = (b: Bit) => ("ring" in b ? 2 * Math.PI * b.ring[2] : Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]));
const share = (bits: readonly Bit[]) => bits.reduce((sum, b) => sum + (b.drawn ? long(b) : 0), 0) / bits.reduce((sum, b) => sum + long(b), 0);

describe("My Sky's pictures", () => {
  it.each(TOPIC_IDS)("has room for every story about %s, none on a line or on top of another", (topic) => {
    const { outline, strokes } = FIGURES[topic];
    // As many as there are, and as there may be with a week's news, or many more one day.
    for (const n of [1, 8, sizeOf(topic), sizeOf(topic) + 6, 120]) {
      const { at, apart } = starsIn(topic, n);
      expect(at, `${n}`).toHaveLength(n);
      for (const [x, y] of at) {
        // Inside: a line from it out to the right crosses the outline an odd number of times.
        const crossed = outline.filter(([bx, by], i) => {
          const [ax, ay] = outline.at(i - 1)!;
          return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax;
        });
        expect(crossed.length % 2, `${x}, ${y}`).toBe(1);
        for (const s of strokes) if ("ring" in s) expect(Math.abs(Math.hypot(x - s.ring[0], y - s.ring[1]) - s.ring[2])).toBeGreaterThan(0.05);
      }
      if (n === sizeOf(topic)) expect(apart).toBeGreaterThan(0.09);
    }
    // From the middle outward, so the picture fills from there.
    const { at } = starsIn(topic, sizeOf(topic));
    const from = (p: readonly [number, number]) => Math.hypot(p[0] - at[0]![0], p[1] - at[0]![1]);
    expect(from(at.at(-1)!)).toBeGreaterThan(from(at[3]!));
    // It stays within its corner of the globe.
    const all: Point[] = [...outline, ...strokes.flatMap((s): readonly Point[] => ("ring" in s ? [[s.ring[0] - s.ring[2], s.ring[1] - s.ring[2]], [s.ring[0] + s.ring[2], s.ring[1] + s.ring[2]]] : s.line))];
    for (const [x, y] of all) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(1.05);
  });
  it.each(TOPIC_IDS)("draws the picture of %s a little further with every story, from nothing to all of it", (topic) => {
    const figure = FIGURES[topic];
    expect(drawnTo(figure, 0).some((b) => b.drawn)).toBe(false);
    expect(drawnTo(figure, 1).every((b) => b.drawn)).toBe(true);
    let last = 0;
    for (let i = 1; i <= 20; i++) {
      const now = share(drawnTo(figure, i / 20));
      expect(now).toBeGreaterThanOrEqual(last - 1e-9);
      // (A ring is there or it isn't, so it can be a ring behind.)
      expect(Math.abs(now - i / 20)).toBeLessThan(0.22);
      last = now;
    }
  });
  it("has the landing tell of the picture a flight took somewhere, and only then", () => {
    const all = storiesOf(BUILT_IN);
    const day = "2027-02-03";
    const [sharks, rockets] = [all.filter((s) => s.topic === "nature"), all.filter((s) => s.topic === "space")];
    const met = (n: number, last: string, ...lists: { id: string }[][]) => Object.fromEntries(lists.flat().map((s) => [s.id, { n, last }]));
    const [now, before] = [(...lists: { id: string }[][]) => met(1, day, ...lists), (...lists: { id: string }[][]) => met(2, "2027-01-20", ...lists)];
    // The first of a corner's stories begins its picture; the second is no news.
    expect(drewOn(all, now(sharks.slice(0, 1)), sharks.slice(0, 1), day)).toEqual({ topic: "nature", was: 0, now: 1, all: sharks.length });
    expect(drewOn(all, { ...before(sharks.slice(0, 1)), ...now(sharks.slice(1, 2)) }, sharks.slice(1, 2), day)).toBeNull();
    // Past half, or whole, is; and of two that got somewhere, the one that's further along.
    const half = Math.ceil(sharks.length / 2);
    const most = { ...before(sharks.slice(0, half - 1)), ...now(sharks.slice(half - 1, half), rockets.slice(0, 1)) };
    expect(drewOn(all, most, [...rockets.slice(0, 1), ...sharks.slice(half - 1, half)], day)).toEqual({ topic: "nature", was: half - 1, now: half, all: sharks.length });
    expect(drewOn(all, { ...before(rockets.slice(1)), ...now(rockets.slice(0, 1)) }, rockets.slice(0, 1), day)).toEqual({ topic: "space", was: rockets.length - 1, now: rockets.length, all: rockets.length });
    // Nothing new on the flight, nothing to tell.
    expect(drewOn(all, met(2, day, rockets), rockets.slice(0, 4), day)).toBeNull();
  });
  it("doesn't count a star it had before, back as a tale, a Twisted or a post", () => {
    const all = storiesOf(BUILT_IN);
    const day = "2027-02-03";
    const nature = all.filter((s) => s.topic === "nature").slice(0, 1);
    const one = (m: { n: number; last: string; jokes?: Met["jokes"] }) => drewOn(all, { [nature[0]!.id]: m }, nature, day);
    expect(one({ n: 1, last: day })).not.toBeNull();
    expect(one({ n: 1, last: day, jokes: { own: day } })).not.toBeNull();
    // Asked once, on another day, and only told again on this flight.
    expect(one({ n: 1, last: "2027-01-05" })).toBeNull();
    // Told at a table or by a post before, and asked for the first time now: as it's really kept, too.
    expect(one({ n: 1, last: day, jokes: { own: "2027-01-20", back: day } })).toBeNull();
    const s = all.find((x): x is Claim => x.kind === "claim" && x.topic === "nature")!;
    const told = afterStop(withHeard(EMPTY, [s], "2027-01-20"), s, true, day);
    expect(drewOn(all, told.met, [s], day)).toBeNull();
    expect(drewOn(all, afterStop(EMPTY, s, true, day).met, [s], day)).toMatchObject({ topic: "nature", was: 0, now: 1 });
  });
  it("says how a picture is coming along, on two lines at most", () => {
    expect([1, 12, 13, 26, 39, 51, 52].map((lit) => saidOf(FIGURES.nature, lit, 52))).toEqual([0, 0, 1, 2, 3, 3, 4].map((i) => FIGURES.nature.says[i]));
    const said = Object.values(FIGURES).flatMap((f) => f.says);
    expect(said.filter((t) => t.length > 44)).toEqual([]);
    expect(new Set(said).size).toBe(said.length);
  });
});
