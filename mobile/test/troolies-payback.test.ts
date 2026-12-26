import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { AHEAD, FIRST_DAY, PAYBACK_FROM, comingUp, dailyFlight, dayAfter, fooledYou, isRematch, known, monthOf, numberTold, payback, type Met } from "../src/lib/troolies/flight";
import { startRun, type Run } from "../src/lib/troolies/game";
import { LANDINGS, landingLine } from "../src/lib/troolies/landings";
import { EMPTY, afterStop, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import type { Story } from "../src/lib/troolies/types";

const today = "2027-03-10";
const missed = (last = "2027-03-01", n = 1): Met => ({ n, ok: 0, last });
const how = (met: Record<string, Met>, seed = 1) => ({ met, month: monthOf(today), rand: seeded(seed), today });
const of = (kind: Story["kind"], n: number) => storiesOf(BUILT_IN).filter((s) => s.kind === kind && !s.months).slice(0, n);

describe("the stories that fooled you", () => {
  it("are those you never got right, slept on, the oldest first", () => {
    const [a, b, c, d, e, f] = of("claim", 6) as [Story, Story, Story, Story, Story, Story];
    const met = { [a.id]: missed("2027-03-05"), [b.id]: missed("2027-02-01", 3), [c.id]: { n: 3, ok: 1, last: "2027-02-01" }, [d.id]: missed(today), [e.id]: { n: 0, ok: 0, last: "2027-02-01" }, [f.id]: missed("2027-01-01") };
    expect(fooledYou(BUILT_IN, how(met)).map((s) => s.id)).toEqual([f.id, b.id, a.id]);
    // None that's on one of the next flights: it has its rematch there.
    expect(fooledYou(BUILT_IN, { ...how(met), soon: new Map([[b.id, 0]]) }).map((s) => s.id)).toEqual([f.id, a.id]);
    expect(fooledYou(BUILT_IN, { ...how(met), today: undefined })).toEqual([]);
  });
});

describe("a payback flight", () => {
  it("comes once there are enough of them, not counting a Big One", () => {
    const met = Object.fromEntries([...of("claim", PAYBACK_FROM - 1), ...of("boss", 2)].map((s) => [s.id, missed()]));
    expect(payback(BUILT_IN, how(met))).toBeNull();
    const [, , , , one] = of("claim", 5);
    expect(payback(BUILT_IN, how({ ...met, [one!.id]: missed() }))).toHaveLength(PAYBACK_FROM + 1);
  });
  it("has one of each kind that fooled you where it can, Troo or Lies between, and ends on a Big One that did", () => {
    const met = Object.fromEntries([...of("claim", 9), ...of("trio", 2), ...of("warp", 2), ...of("guess", 2), ...of("boss", 1)].map((s) => [s.id, missed()]));
    const stops = payback(BUILT_IN, how(met))!;
    expect(stops.map((s) => s.kind)).toEqual(["claim", "warp", "claim", "trio", "claim", "guess", "claim", "boss"]);
    expect(stops.every((s) => met[s.id])).toBe(true);
    // With no other kind among them, they're all Troo or Lies.
    const claims = Object.fromEntries(of("claim", 9).map((s) => [s.id, missed()]));
    const [last, ...rest] = [...payback(BUILT_IN, how(claims))!].reverse();
    expect(rest.map((s) => s.kind)).toEqual(Array(7).fill("claim"));
    expect(last!.kind).toBe("boss");
  });
  it("tells a Troo or Lie either way around, and never all of them with the same answer", () => {
    const met = Object.fromEntries(of("claim", 7).map((s) => [s.id, missed()]));
    let turned = 0;
    for (let n = 0; n < 200; n++) {
      const claims = payback(BUILT_IN, how(met, n))!.flatMap((s) => (s.kind === "claim" ? [s] : []));
      expect(new Set(claims.map((s) => s.troo)).size, String(n)).toBe(2);
      turned += claims.filter((s) => s.say !== (storyOf(BUILT_IN, s.id) as typeof s).say).length / claims.length;
    }
    expect(turned / 200).toBeGreaterThan(0.4);
    expect(turned / 200).toBeLessThan(0.6);
  });
  it("with no Big One lost, ends on one from weeks ago, for its other round", () => {
    const claims = Object.fromEntries(of("claim", 7).map((s) => [s.id, missed()]));
    const [old, late] = of("boss", 2) as [Story, Story];
    const met = { ...claims, [old.id]: { n: 1, ok: 1, last: "2027-01-02" }, [late.id]: { n: 1, ok: 1, last: "2027-03-08" } };
    const last = payback(BUILT_IN, how(met))!.at(-1)!;
    expect(last).toMatchObject({ id: old.id, kind: "boss" });
    expect("first" in last && last.first).toBeTruthy();
  });
  it("holds only what fooled you, whoever flies and for however long, and nothing the coming week has or that gives another away", () => {
    for (const luck of [0.35, 0.6, 0.85]) {
      const rand = seeded(Math.round(luck * 100));
      const met: Record<string, Met> = {};
      let flown = 0;
      for (let i = 0, day = FIRST_DAY; i < 120; i++, day = dayAfter(day)) {
        const soon = new Map([...comingUp(BUILT_IN, day, met, AHEAD), ...known(dailyFlight(BUILT_IN, day, null, met), i).map((s) => [s.id, 0] as const)]);
        const by = { met, month: monthOf(day), rand, soon, today: day };
        const stops = payback(BUILT_IN, by);
        const due = fooledYou(BUILT_IN, by);
        // (There may be enough of them and still no flight, when they're nearly all of a kind, Time Warps say: no two of those are next to each other. Or when one of them gives another away.)
        const owed = due.filter((s) => s.kind !== "boss");
        const seats = (on: Story[]): boolean =>
          on.length === PAYBACK_FROM || owed.some((s) => (s.kind === "claim" || s.kind !== on.at(-1)?.kind) && !on.some((x) => numberTold(x).some((id) => numberTold(s).includes(id))) && seats([...on, s]));
        expect(Boolean(stops), `${day}: ${owed.map((s) => s.kind)}`).toBe(seats([]));
        if (stops) {
          const [boss, ...rest] = [...stops].reverse() as [Story, ...Story[]];
          expect(boss.kind).toBe("boss");
          expect(rest.length).toBeGreaterThanOrEqual(PAYBACK_FROM);
          expect(rest.length).toBeLessThanOrEqual(7);
          for (const s of rest) expect(isRematch(met[s.id], day) && s.kind !== "boss" && (soon.get(s.id) ?? AHEAD) >= AHEAD, `${day}: ${s.id}`).toBe(true);
          rest.forEach((s, k) => expect(k > 0 && s.kind !== "claim" && rest[k - 1]!.kind === s.kind, day).toBe(false));
          const told = stops.flatMap((s) => [...new Set(numberTold(s))]);
          expect(new Set(told).size, day).toBe(told.length);
          flown++;
          // Every third day it's flown, too.
          if (i % 3 === 0) for (const s of stops) met[s.id] = { n: (met[s.id]?.n ?? 0) + 1, ok: (met[s.id]?.ok ?? 0) + Number(rand() < luck + 0.2), last: day };
        }
        for (const s of known(dailyFlight(BUILT_IN, day, null, met), i)) Object.assign(met, afterStop({ ...EMPTY, met }, s, rand() < luck, day).met);
      }
      expect(flown, String(luck)).toBeGreaterThan(luck > 0.8 ? 10 : 60);
    }
  }, 30_000);
  it("has landing lines of its own, by how much of it you paid back, also when it was left partway", () => {
    const met = Object.fromEntries(of("claim", 7).map((s) => [s.id, missed()]));
    const stops = payback(BUILT_IN, how(met))!;
    const landed = (right: number): Run => ({ ...startRun("free", today, stops), payback: true, at: stops.length, marks: stops.map((s, i) => ({ id: s.id, kind: s.kind, ok: i < right, points: 0 })) });
    for (let nth = 0; nth < 3; nth++) {
      expect(LANDINGS.even).toContain(landingLine(landed(8), nth));
      expect(LANDINGS.settled).toContain(landingLine(landed(4), nth));
      expect(LANDINGS.owed).toContain(landingLine(landed(3), nth));
      expect(LANDINGS.owed).toContain(landingLine({ ...landed(0), lit: [false, false, false] }, nth));
    }
    const run: Run = { ...landed(1), at: 1, marks: landed(1).marks.slice(0, 1) };
    const back = resumed(readProgress(JSON.stringify(withOpen({ ...EMPTY, met }, run))), "free", today, (id) => storyOf(BUILT_IN, id));
    expect(back?.stops.map((s) => s.id)).toEqual(stops.map((s) => s.id));
    expect(back?.payback).toBe(true);
  });
});
