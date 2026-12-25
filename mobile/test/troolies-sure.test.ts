import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { planetOf } from "../src/lib/troolies/days";
import { FISHY_FROM, dailyFlight, known, seedOf } from "../src/lib/troolies/flight";
import { SAID, SURE, afterAnswer, answer, ask, lockIn, startRun, sureAt, tipsFor, willAsk, withStar, type Run } from "../src/lib/troolies/game";
import { LINES, stampFor, swayed } from "../src/lib/troolies/lines";
import { EMPTY, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import type { Claim } from "../src/lib/troolies/types";

const day = (n: number) => new Date(Date.parse("2027-01-03T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const DAYS = Array.from({ length: 280 }, (_, n) => day(n));
/** A day's flight as the game sets it off. */
const flight = (on: string, flights = 30): Run => {
  const planet = planetOf(on).id;
  const stops = known(dailyFlight(BUILT_IN, on), flights);
  const rand = seeded(seedOf(`tips:${on}`));
  return startRun("daily", on, stops, planet, tipsFor(stops, planet, rand), undefined, sureAt(stops, planet, rand, flights));
};
const flights = DAYS.map((d) => flight(d));
/** Flown on to where Oo asks, every answer right. */
const upTo = (run: Run): Run => ({ ...run, at: run.sure!, marks: run.stops.slice(0, run.sure!).map(({ id, kind }) => ({ id, kind, ok: true, points: 100 })) });
const asking = flights.filter((r) => r.sure !== null && r.sure !== SURE.star).map(upTo);
/** The flights where it's waiting for your star. */
const starry = flights.filter((r) => r.sure === SURE.star);

describe("“You sure?”", () => {
  it("comes up on about one flight in three, at any Troo or Lie but the first or wherever the star goes, and never on Lie-day", () => {
    for (const run of asking) {
      expect(run.stops[run.sure!]!.kind).toBe("claim");
      expect(run.sure).toBeGreaterThan(run.stops.findIndex((s) => s.kind === "claim"));
    }
    for (const run of [...asking, ...starry]) expect(run.planet).not.toBe("venus");
    const others = flights.filter((r) => r.planet !== "venus");
    const share = (asking.length + starry.length) / others.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.45);
    // Now it's the star it waits for, now it isn't.
    expect(starry.length).toBeGreaterThan(12);
    expect(asking.length).toBeGreaterThan(starry.length);
    // Not always the same one of them.
    const nth = asking.map((r) => r.stops.slice(0, r.sure!).filter((s) => s.kind === "claim").length);
    expect(new Set(nth).size).toBeGreaterThan(1);
  });

  it("is new to somebody's second week, the same for everybody after that, and leaves Oo's tips as they were", () => {
    for (const d of DAYS.slice(0, 30)) {
      expect(flight(d, SURE.from - 1).sure).toBeNull();
      const [a, b] = [flight(d, FISHY_FROM), flight(d, 200)];
      expect(a.sure).toBe(b.sure);
      // (Before that, there's a Troo or Lie in a Smells Fishy's seat, and Oo may stop you there.)
      if (!b.stops.some((s) => s.kind === "fishy")) expect(flight(d, SURE.from).sure).toBe(b.sure);
      const stops = known(dailyFlight(BUILT_IN, d), 200);
      expect(b.tips).toEqual(tipsFor(stops, planetOf(d).id, seeded(seedOf(`tips:${d}`))));
    }
  });

  it("says nothing about the answer: where it's asked, about half are troo", () => {
    const troo = asking.filter((r) => (r.stops[r.sure!] as Claim).troo).length / asking.length;
    expect(troo).toBeGreaterThan(0.4);
    expect(troo).toBeLessThan(0.6);
  });

  it("is asked once, and not where Oo has told you what it is; a gold star doesn't keep it away", () => {
    const run = asking[0]!;
    expect(willAsk(run)).toBe(true);
    expect(willAsk({ ...run, at: run.at - 1 })).toBe(false);
    expect(willAsk(lockIn(run, SAID.troo))).toBe(false);
    expect(willAsk(withStar(run, true))).toBe(true);
    // (With its one question still to ask.)
    const told = ask({ ...run, asks: 1, asked: [] });
    expect(told.asked).toEqual([run.at]);
    expect(willAsk(told)).toBe(false);
  });

  it("comes to whichever answer has your gold star on it, on the flights where it waits for that, and only there", () => {
    const nth = (r: Run) => r.stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
    for (const run of starry) {
      for (const at of nth(run)) {
        const here = upTo({ ...run, sure: at });
        const before = { ...here, sure: SURE.star };
        expect(willAsk(before)).toBe(false);
        const starred = withStar(before, true);
        expect(willAsk(starred)).toBe(true);
        const out = answer(lockIn(starred, (run.stops[at] as Claim).troo ? SAID.troo : SAID.lie), true, 100);
        const next = afterAnswer(out.run, true, out.points);
        expect(next.marks.at(-1)).toMatchObject({ gold: true, stuck: true });
        expect(willAsk(next)).toBe(false);
      }
    }
    // A star on another answer brings it nowhere else, nor to a flight where it won't ask.
    const run = asking.find((r) => r.at === nth(r)[2])!;
    const at = nth(run)[1]!;
    const starred = withStar({ ...run, at, marks: run.marks.slice(0, at) }, true);
    expect(willAsk(starred)).toBe(false);
    expect(willAsk({ ...starred, sure: null })).toBe(false);
  });

  it("is asked again after the app was closed, with your gold star where you left it", () => {
    const run = starry[0]!;
    const at = run.stops.findIndex((s) => s.kind === "claim");
    const here = withStar({ ...run, at, marks: run.stops.slice(0, at).map(({ id, kind }) => ({ id, kind, ok: true, points: 100 })) }, true);
    const find = (id: string) => storyOf(BUILT_IN, id);
    const back = (r: Run) => resumed(readProgress(JSON.stringify(withOpen(EMPTY, r))), "daily", run.day, find);
    const asked = lockIn(here, SAID.lie);
    expect(back(asked)).toMatchObject({ starred: [at], stars: asked.stars, locked: [SAID.lie] });
    // Taken off while Oo was asking: in your hand.
    expect(back(withStar(asked, false))).toMatchObject({ starred: [], stars: asked.stars + 1, locked: [SAID.lie] });
  });

  it("keeps whether you stuck to it, whichever way it went, and is over with its stop", () => {
    for (const run of [asking.find((r) => (r.stops[r.at] as Claim).troo)!, asking.find((r) => !(r.stops[r.at] as Claim).troo)!]) {
      const { troo } = run.stops[run.at] as Claim;
      for (const first of [true, false])
        for (const then of [true, false]) {
          const locked = lockIn(run, first ? SAID.troo : SAID.lie);
          const ok = then === troo;
          const out = answer(locked, ok, ok ? 100 : 0);
          const next = afterAnswer(out.run, ok, out.points);
          expect(next.marks.at(-1)).toMatchObject({ kind: "claim", ok, stuck: first === then });
          expect(next.locked).toEqual([]);
          expect(willAsk(next)).toBe(false);
        }
      // Not asked, nothing's kept of it.
      expect(afterAnswer(answer(run, true, 100).run, true, 100).marks.at(-1)).not.toHaveProperty("stuck");
    }
  });

  it("can't be got around by leaving: it's still asking when you come back", () => {
    const find = (id: string) => storiesOf(BUILT_IN).find((s) => s.id === id) ?? null;
    const back = (r: Run) => resumed(readProgress(JSON.stringify(withOpen({ ...EMPTY, flights: 30 }, r))), "daily", r.day, find)!;
    const run = asking[0]!;
    const left = back(lockIn(run, SAID.troo));
    expect([left.at, left.sure, left.locked]).toEqual([run.at, run.at, [SAID.troo]]);
    expect(willAsk(left)).toBe(false);
    // Left before it was asked, it's still to come.
    expect(willAsk(back(run))).toBe(true);
    // A flight kept before there was such a thing has none.
    const { sure: _sure, ...before } = run;
    expect(back(before as Run).sure).toBeNull();
  });

  it("has a stamp and a word of Oo's for each way it can go, all short enough for their places", () => {
    expect([swayed(true, true), swayed(false, true), swayed(true, false), swayed(false, false)]).toEqual(["unmoved", "stubborn", "rescued", "folded"]);
    const plain = { ok: true, troo: false, golden: true, rematch: false, asked: null };
    expect(LINES.unmoved).toContain(stampFor({ ...plain, stuck: true }));
    expect(LINES.folded).toContain(stampFor({ ...plain, ok: false, stuck: false }));
    expect(LINES.golden).toContain(stampFor(plain));
    for (const kind of ["unmoved", "stubborn", "rescued", "folded"] as const) {
      for (const s of LINES[kind]) {
        expect(s).toBe(s.toUpperCase());
        expect(s.length, s).toBeLessThanOrEqual(12);
      }
      for (const s of LINES[`${kind}Oo`]) expect(s.length, s).toBeLessThanOrEqual(28);
    }
    for (const s of [...LINES.doubt, ...LINES.doubtStar]) expect(s.length, s).toBeLessThanOrEqual(16);
    for (const s of [...LINES.firm, ...LINES.turned]) expect(s.length, s).toBeLessThanOrEqual(25);
  });
});
