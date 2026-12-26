import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { BUILT_IN, storiesOf } from "../src/lib/troolies/deck";
import { dealFaceOff } from "../src/lib/troolies/faceoff";
import { AHEAD, FIRST_DAY, dailyFlight, dayAfter, freeFlight, gently, firstFlight, known, monthOf, numberTold, payback, rushClaims, steered, toldOn, type Met } from "../src/lib/troolies/flight";
import { dealPass } from "../src/lib/troolies/pass";
import { dealTable } from "../src/lib/troolies/table";
import type { Boss, Story } from "../src/lib/troolies/types";

/** Somebody who has flown every day's flight up to `days`, and what they had on the last one; they miss one in five. */
function flown(days: number): { met: Record<string, Met>; today: string; flight: Story[] } {
  const met: Record<string, Met> = {};
  let day = FIRST_DAY;
  for (let n = 0; ; n++, day = dayAfter(day)) {
    const flight = known(n ? dailyFlight(BUILT_IN, day, null, met) : gently(firstFlight(BUILT_IN)), n);
    flight.forEach((s, i) => (met[s.id] = s.kind === "tale" ? { ...met[s.id]!, tale: day } : { ...met[s.id], n: (met[s.id]?.n ?? 0) + 1, ok: (met[s.id]?.ok ?? 0) + ((n + i) % 5 ? 1 : 0), last: day }));
    if (n === days) return { met, today: day, flight };
  }
}

describe("what was told today", () => {
  it("is each story itself, the ones that tell its number, and the ones about the same thing", () => {
    const at = (last: string): Met => ({ n: 1, ok: 1, last });
    const told = (id: string, met: Met = at("2027-01-16")) => [...toldOn(BUILT_IN, { [id]: met }, "2027-01-16")].sort();
    // The golden toilet's price, and the story of its sale; the two AIs that ran a snack shop.
    expect(told("gold-toilet-price")).toEqual(expect.arrayContaining(["gold-toilet-auction", "gold-toilet-price"]));
    expect(told("gold-toilet-auction")).toContain("gold-toilet-price");
    expect(told("ai-blue-blazer")).toEqual(["ai-blue-blazer", "ai-vending-machine"]);
    expect(told("ai-vending-machine")).toEqual(["ai-blue-blazer", "ai-vending-machine"]);
    // Heard at a table counts, and so does Oo's telling of it; yesterday doesn't.
    expect(told("hippo-milk", { n: 0, ok: 0, last: "2027-01-16" })).toEqual(["hippo-milk"]);
    expect(told("oleary-cow", { ...at("2027-01-01"), tale: "2027-01-16" })).toContain("oleary-cow");
    expect(told("hippo-milk", at("2027-01-15"))).toEqual([]);
  });

  it("doesn't come back the same day, whatever else is played: in a Rush, on a free flight, or with somebody else", () => {
    for (const days of [9, 23, 40, 75]) {
      const { met, today } = flown(days);
      const had = toldOn(BUILT_IN, met, today);
      expect(had.size).toBeGreaterThan(7);
      for (let seed = 0; seed < 12; seed++) {
        const how = { met, month: monthOf(today), rand: seeded(seed), today, had };
        const again = (list: readonly { id: string }[]) => list.filter((s) => had.has(s.id)).map((s) => s.id);
        expect(again(freeFlight(BUILT_IN, { ...how, day: today })), `a free flight after ${days}`).toEqual([]);
        expect(again(rushClaims(BUILT_IN, { ...how, day: today }).slice(0, 25)), `a Rush after ${days}`).toEqual([]);
        expect(again(dealFaceOff(BUILT_IN, how)), `a Face-Off after ${days}`).toEqual([]);
        expect(again(dealPass(BUILT_IN, how).map((t) => t.story)), `Pass the Lie after ${days}`).toEqual([]);
        expect(again(dealTable(BUILT_IN, 4, 2, how).flatMap((t) => t.claims)), `a table after ${days}`).toEqual([]);
        expect(again(payback(BUILT_IN, how) ?? []), `payback after ${days}`).toEqual([]);
      }
    }
  });

  it("still comes when there's nothing else", () => {
    const met = Object.fromEntries(storiesOf(BUILT_IN).map((s): [string, Met] => [s.id, { n: 1, ok: 1, last: "2027-01-16" }]));
    const how = { met, month: 1, rand: seeded(1), today: "2027-01-16", had: toldOn(BUILT_IN, met, "2027-01-16") };
    expect(freeFlight(BUILT_IN, { ...how, day: how.today }).length).toBeGreaterThan(5);
    expect(rushClaims(BUILT_IN, { ...how, day: how.today }).length).toBeGreaterThan(50);
    expect(dealFaceOff(BUILT_IN, how).length).toBeGreaterThan(9);
    expect(dealPass(BUILT_IN, how)).toHaveLength(7);
  });
});

describe("a Big One that Oo told you by the fire", () => {
  it("isn't asked on a flight you pick within a week of it", () => {
    const today = "2027-02-10";
    const old: Met = { n: 1, ok: 0, last: "2027-01-02" };
    for (const [i, boss] of BUILT_IN.bosses.filter((s) => s.tale && !s.months).entries()) {
      // Every other one was asked lately, so this would be the one to ask.
      const met = (tale: string): Record<string, Met> => ({ ...Object.fromEntries([...BUILT_IN.claims.slice(0, 12), ...BUILT_IN.bosses].map((s) => [s.id, { n: 1, ok: s.id === boss.id ? 0 : 1, last: "2027-02-01" }])), [boss.id]: { ...old, tale } });
      const asked = (tale: string) => {
        const how = { met: met(tale), month: monthOf(today), rand: seeded(i), today };
        return [steered(freeFlight(BUILT_IN, how), BUILT_IN, boss.topic, how), freeFlight(BUILT_IN, how)].map((stops) => stops.filter((s): s is Boss => s.kind === "boss").some((s) => numberTold(s).includes(boss.id)));
      };
      expect(asked("2027-02-09"), boss.id).toEqual([false, false]);
      expect(asked("2027-02-03").some(Boolean), `${boss.id}, a week after`).toBe(true);
    }
    expect(AHEAD).toBe(7);
  });
  it("nor on a payback flight, though it did fool you", () => {
    const today = "2027-02-10";
    const claims = Object.fromEntries(BUILT_IN.claims.filter((s) => !s.months).slice(0, 7).map((s): [string, Met] => [s.id, { n: 1, ok: 0, last: "2027-01-20" }]));
    const last = (tale: string) => payback(BUILT_IN, { met: { ...claims, "oleary-cow": { n: 1, ok: 0, last: "2027-01-10", tale } }, month: 2, rand: seeded(3), today })!.at(-1)!.id;
    expect(last("2027-02-08")).not.toBe("oleary-cow");
    expect(last("2027-01-25")).toBe("oleary-cow");
  });
});
