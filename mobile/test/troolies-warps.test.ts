import { describe, expect, it } from "vitest";
import { BUILT_IN, storyOf } from "../src/lib/troolies/deck";
import { AHEAD, FIRST_DAY, comingUp, dailyFlight, dayAfter, freeFlight, numberTold, spoils, steered, stopsBefore } from "../src/lib/troolies/flight";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Story, Warp } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const told = BUILT_IN.warps.filter((w) => w.of);
const bad = (rule: (w: Warp) => unknown) => told.filter(rule).map((w) => w.id);
const isWarp = (s: Story): s is Warp => s.kind === "warp";
/** Whether a flight has a Time Warp on it and something that tells its year. */
const together = (f: readonly Story[]) => f.some((w) => isWarp(w) && f.some((s) => s !== w && numberTold(s).some((id) => numberTold(w).includes(id))));

describe("Time Warps made of a year another story tells", () => {
  it("each name that story, which is about the same thing, and have a joke of their own", () => {
    expect(told.length).toBe(40);
    const story = (w: Warp) => storyOf(BUILT_IN, w.of!);
    expect(bad((w) => !story(w) || ["warp", "guess", "eggs"].includes(story(w)!.kind))).toEqual([]);
    expect(bad((w) => story(w)!.topic !== w.topic)).toEqual([]);
    expect(new Set(told.map((w) => w.of)).size).toBe(told.length);
    const jokes = new Set([...BUILT_IN.claims, ...BUILT_IN.trios, ...BUILT_IN.bosses, ...BUILT_IN.guesses, ...BUILT_IN.eggs].map((s) => s.punch));
    expect(bad((w) => jokes.has(w.punch))).toEqual([]);
    expect(new Set(BUILT_IN.warps.map((w) => w.punch)).size).toBe(BUILT_IN.warps.length);
  });
  it("have the very year that story tells", () => {
    // (Two are worked out from it: he was born in 1928 and turned 96, and the girl on the mail train went the year after parcel post began.)
    const out = bad((w) => !JSON.stringify({ ...storyOf(BUILT_IN, w.of!), source: null }).includes(String(w.year)));
    expect(out.sort()).toEqual(["mailed-girl-year", "tyler-grandson-year"]);
  });
  it("never say it themselves before the dial is locked", () => {
    expect(BUILT_IN.warps.filter((w) => /\b(1[0-9]|20)\d\d\b/.test(w.say) && w.say.includes(String(w.year))).map((w) => w.id)).toEqual([]);
  });
});

describe("a year another story tells", () => {
  const days = Array.from({ length: 130 }).reduce<string[]>((all) => [...all, dayAfter(all.at(-1)!)], [FIRST_DAY]);
  const flights = days.map((d) => dailyFlight(BUILT_IN, d));
  it("isn't told by anything within days of its Time Warp, the first time through", () => {
    const near: string[] = [];
    // (The pairs come around sooner than that: they go by what you've had by then, `justTold`.)
    const pairs = BUILT_IN.eggs.filter((s) => !s.months).length;
    const again = (s: Story, k: number) => s.kind === "eggs" && stopsBefore(k, "eggs") >= pairs;
    flights.slice(0, 79).forEach((f, i) => {
      for (const w of f.filter(isWarp)) if (w.of) for (let k = Math.max(0, i - 5); k <= i + 5; k++) for (const s of flights[k]!) if (s !== w && !again(s, k) && numberTold(s).some((id) => numberTold(w).includes(id))) near.push(`${w.id}, day ${i}: ${s.id} on day ${k}`);
    });
    expect(near).toEqual([]);
  });
  it("is never on a flight with it: not a day's, a free one's, or one turned toward a corner of the sky", () => {
    expect(days.filter((_, i) => together(flights[i]!))).toEqual([]);
    const after = [undefined, ...told, ...told.map((w) => storyOf(BUILT_IN, w.of!)!)];
    for (const topic of TOPIC_IDS) {
      for (let n = 0; n < 60; n++) {
        const how = { met: {}, month: 4, rand: seeded(n * 17 + 3) };
        const hidden = after[(n * 11 + topic.length) % after.length];
        const dealt = freeFlight(BUILT_IN, { ...how, hidden });
        expect(together(dealt), `${topic} ${n} ${hidden?.id}`).toBe(false);
        expect(together(steered(dealt, BUILT_IN, topic, how)), `${topic} ${n} ${hidden?.id}, turned`).toBe(false);
      }
    }
  });
  it("isn't on a flight to a hidden Ballpark, or a Chicken or Egg, that has the same story to tell", () => {
    const shared = [...BUILT_IN.guesses, ...BUILT_IN.eggs].filter((g) => told.some((w) => numberTold(g).includes(w.of!)));
    expect(shared.length).toBeGreaterThan(5);
    for (const hidden of shared) {
      for (let n = 0; n < 40; n += 1) {
        const flight = freeFlight(BUILT_IN, { met: {}, month: 4, rand: seeded(n), hidden });
        expect(flight.filter((s) => s !== hidden && numberTold(s).some((id) => numberTold(hidden).includes(id))).map((s) => `${s.id} with ${hidden.id}, ${n}`)).toEqual([]);
      }
    }
  });
  it("isn't given away by a free flight in the days before, or the other way around", () => {
    const at = flights.findIndex((f) => f.some((s) => isWarp(s) && s.of));
    const w = flights[at]!.find((s): s is Warp => isWarp(s) && Boolean(s.of))!;
    const soon = comingUp(BUILT_IN, days[at - AHEAD + 1]!);
    expect(spoils(storyOf(BUILT_IN, w.of!)!, soon)).toBe(true);
    const ahead = flights.slice(0, AHEAD).flat().find((s) => told.some((x) => x.of === s.id))!;
    expect(spoils(told.find((x) => x.of === ahead.id)!, comingUp(BUILT_IN, FIRST_DAY))).toBe(true);
  });
});
