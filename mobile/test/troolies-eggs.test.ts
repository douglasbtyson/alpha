import { describe, expect, it } from "vitest";
import { EGG_FOR, planetOf, routeOf, stopsOf } from "../src/lib/troolies/days";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { capital, gapOf, onPlates, platesOn, sidesOf, toldBy } from "../src/lib/troolies/eggs";
import { AHEAD, EGGS_APART, EGGS_FROM, FIB_FROM, FIRST_DAY, comingUp, dailyFlight, dayAfter, daysBetween, firstFlight, freeFlight, gently, inPlayOrder, inSeason, justTold, known, monthOf, punched, spoils, steered, thingsIn, type Met } from "../src/lib/troolies/flight";
import { SCORE, answer, canAsk, canStar, lockIn, startRun } from "../src/lib/troolies/game";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import { layoutFor, lineWidth } from "../src/lib/troolies/layout";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Eggs, Story } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const eggs = BUILT_IN.eggs;
const isEggs = (s: Story): s is Eggs => s.kind === "eggs";
const of = (rule: (s: Eggs) => unknown) => eggs.filter(rule).map((s) => s.id);
const cats = eggs.find((s) => s.id === "cats-or-coke")!;

describe("Chicken or Egg's pairs", () => {
  it("have the older one first, both years in their story, and neither in a name", () => {
    expect(eggs.length).toBeGreaterThan(40);
    expect(of((s) => gapOf(s) < 1)).toEqual([]);
    expect(of((s) => [s.first, s.then].some((t) => !s.story.includes(String(t.year))))).toEqual([]);
    expect(of((s) => [s.first, s.then].some((t) => /\d{4}/.test(t.name)))).toEqual([]);
    expect(of((s) => /\d{4}/.test(s.punch))).toEqual([]);
  });
  it("take each year from a story that tells it, and the page that settles it too", () => {
    const wrong = eggs.flatMap((s) => [s.first, s.then].filter((t) => {
      const told = storyOf(BUILT_IN, t.of);
      return !told || told.kind === "eggs" || t.source !== told.source || !JSON.stringify({ ...told, source: undefined }).includes(String(t.year));
    }).map((t) => `${s.id}: ${t.of}`));
    expect(wrong).toEqual([]);
  });
  it("have names that fit their plates on every iPhone, with no word cut in two", () => {
    for (const [w, h, top, bottom] of [[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 50, 34], [390, 844, 47, 34], [393, 852, 59, 34], [430, 932, 59, 34], [820, 1180, 24, 20]] as const) {
      const l = layoutFor({ w, h, top, bottom });
      const { wide, pad } = platesOn(l);
      for (const s of eggs) {
        const { texts, size, tall } = onPlates(sidesOf(s).map((t) => t.name), l);
        expect(tall, `${s.id} on ${w}x${h}`).toBeLessThan(97);
        for (const t of texts) for (const word of t.split(" ")) expect(lineWidth(word) * size, `${word} on ${w}x${h}`).toBeLessThanOrEqual(wide - 2 * pad - 2);
      }
    }
    // Two last words that would be wider than the plate together go on a line each.
    const l = layoutFor({ w: 390, h: 844, top: 47, bottom: 34 });
    expect(onPlates(["Ben Franklin losing to a chess “machine”", "the first emoji"], l).texts).toEqual(["Ben Franklin losing to a chess “machine”", "The first\u00a0emoji"]);
  });
  it("ask about them from left to right, the older one on either side as often", () => {
    for (const s of eggs) {
      const [a, b] = sidesOf(s);
      expect(new Set([a, b])).toEqual(new Set([s.first, s.then]));
      expect(s.say).toBe(`Which came first: ${a.name} or ${b.name}?`);
      expect(a.emoji).not.toBe(b.emoji);
    }
    const left = eggs.filter((s) => sidesOf(s)[0] === s.first).length / eggs.length;
    expect(left).toBeGreaterThan(0.42);
    expect(left).toBeLessThan(0.58);
  });
  it("start a name on its own with a capital, inside quotes too", () => {
    expect(["the Oreo", "“Jingle Bells” played in space", "“new” Coke", "Photoshop"].map(capital)).toEqual(["The Oreo", "“Jingle Bells” played in space", "“New” Coke", "Photoshop"]);
  });
});

describe("where Chicken or Egg flies", () => {
  const days = Array.from({ length: 120 }, (_, i) => i).reduce<string[]>((a) => [...a, a.length ? dayAfter(a.at(-1)!) : FIRST_DAY], []);
  const flights = days.map((d, n) => ({ d, n, f: dailyFlight(BUILT_IN, d) }));
  const withOne = flights.filter(({ f }) => f.some(isEggs));
  const ofDay = (f: readonly Story[]) => f.find(isEggs)!;
  it("on five days of the week, in place of one other stop, and never of a Troo or Lie", () => {
    expect(new Set(withOne.map(({ d }) => planetOf(d).id))).toEqual(new Set(["moon", "mars", "mercury", "venus", "saturn"]));
    for (const { d, f } of flights) {
      const planet = planetOf(d).id;
      expect(f.filter(isEggs).length, d).toBe(stopsOf(planet, "eggs"));
      expect(stopsOf(planet, "eggs"), d).toBe(EGG_FOR[planet] ? 1 : 0);
      if (!EGG_FOR[planet]) continue;
      const at = f.findIndex(isEggs);
      expect(routeOf(planet)[at], d).toBe(EGG_FOR[planet]);
      expect(ofDay(f).instead!.kind, d).toBe(EGG_FOR[planet]);
      expect(EGG_FOR[planet]).not.toBe("claim");
    }
  });
  it("only once you've landed a week of flights: until then you get what it's in place of", () => {
    expect(EGGS_FROM).toBeGreaterThan(FIB_FROM);
    for (const { d, f } of withOne.slice(0, 20)) {
      expect(ofDay(known(f, EGGS_FROM)), d).toBe(ofDay(f));
      const before = known(f, EGGS_FROM - 1);
      expect(before.map((s) => (s.kind === "fishy" ? "claim" : s.kind === "bend" ? "fib" : s.kind)), d).toEqual([...routeOf(planetOf(d).id)]);
      expect(before, d).toContain(ofDay(f).instead);
      expect(gently(f).some(isEggs), d).toBe(false);
    }
    expect(firstFlight(BUILT_IN).some(isEggs)).toBe(false);
  });
  /** The flights with one until they've all been: the first time through. */
  const firstTime = withOne.slice(0, eggs.filter((s) => !s.months).length);
  it("a new one each time, never two about the same thing within ten days", () => {
    const flown = firstTime.map(({ f, n }) => ({ n, s: ofDay(f) })).filter(({ s }) => !s.months);
    expect(new Set(flown.map(({ s }) => s.id)).size).toBe(flown.length);
    const close = flown.flatMap((a) => flown.filter((b) => b.n > a.n && b.n - a.n < EGGS_APART && thingsIn(b.s).some((t) => thingsIn(a.s).includes(t))).map((b) => `${a.s.id}, ${b.s.id}`));
    expect(close).toEqual([]);
  });
  it("never about anything another one was about in the ten days before, however long you've been flying", () => {
    // (The first selfie, and the first one on a spacewalk: two answers alike, whatever they're called.)
    expect(thingsIn(eggs.find((s) => s.id === "selfie-or-squid")!)).toContain("selfie");
    const met: Record<string, Met> = {};
    const seen: { d: string; s: Eggs }[] = [];
    for (let i = 0, d = FIRST_DAY; i < 400; i++, d = dayAfter(d)) {
      const f = known(dailyFlight(BUILT_IN, d, null, met), i);
      for (const s of f) Object.assign(met, afterStop({ ...EMPTY, met }, s, false, d).met);
      const s = f.find(isEggs);
      if (s) seen.push({ d, s });
    }
    expect(seen.length).toBeGreaterThan(270);
    const again = seen.flatMap(({ d, s }, i) => seen.slice(Math.max(0, i - EGGS_APART), i).filter((x) => daysBetween(x.d, d) < EGGS_APART && thingsIn(x.s).some((t) => thingsIn(s).includes(t))).map((x) => `${x.s.id} ${x.d}, ${s.id} ${d}`));
    expect(again).toEqual([]);
  });
  it("never near a story that tells one of its years, the first time through", () => {
    const near: string[] = [];
    for (const { f, n } of firstTime) for (let k = Math.max(0, n - 4); k <= n + 4; k++) if (flights[k]!.f.some((s) => toldBy(ofDay(f)).includes(s.id))) near.push(`${ofDay(f).id}, day ${n}: on day ${k}`);
    expect(near).toEqual([]);
  });
  it("never beside one, on any day or any free flight", () => {
    const together = (f: readonly Story[]) => f.some((e) => isEggs(e) && f.some((s) => toldBy(e).includes(s.id) || (s.kind === "guess" && s.of && toldBy(e).includes(s.of))));
    for (const { d, f } of flights) expect(together(f), d).toBe(false);
    for (let n = 0; n < 200; n++) {
      const how = { met: {}, month: 3, rand: seeded(n) };
      const dealt = freeFlight(BUILT_IN, { ...how, hidden: n % 2 ? eggs[n % eggs.length] : undefined });
      expect(together(dealt), String(n)).toBe(false);
      const topic = TOPIC_IDS[n % TOPIC_IDS.length]!;
      expect(together(steered(dealt, BUILT_IN, topic, how)), `${topic} ${n}`).toBe(false);
    }
  });
  it("never in the days after its years were told, nor the other way around, however long you've been flying", () => {
    // Somebody who flies every day's flight, and a free one after it.
    const met: Record<string, Met> = {};
    const rand = seeded(12);
    const flown = (f: readonly Story[], day: string) => {
      for (const s of f) Object.assign(met, afterStop({ ...EMPTY, met }, s, rand() < 0.7, day).met);
    };
    let pairs = 0;
    for (const day of days.slice(0, 90)) {
      const daily = dailyFlight(BUILT_IN, day, null, met);
      const told = daily.filter((s) => s.kind !== "claim" && justTold(BUILT_IN, met, day, 4)(s)).map((s) => s.id);
      expect(told, day).toEqual([]);
      flown(daily, day);
      const how = { met, month: monthOf(day), rand, soon: comingUp(BUILT_IN, day, met), today: day };
      const free = freeFlight(BUILT_IN, { ...how, day });
      expect(free.filter(justTold(BUILT_IN, met, day, AHEAD)).map((s) => s.id), day).toEqual([]);
      // And it's a pair you haven't had for weeks, or none at all.
      const pair = free.find(isEggs);
      if (pair) pairs++;
      if (pair && met[pair.id]) expect(daysBetween(met[pair.id]!.last, day), `${pair.id}, ${day}`).toBeGreaterThanOrEqual(24);
      flown(free, day);
    }
    expect(pairs).toBeGreaterThan(30);
    // (A busy computer needs longer than the usual five seconds.)
  }, 30_000);
  it("on a free flight too, where the one you're after is there however new you are to them", () => {
    const how = { met: {}, month: 3, rand: seeded(4) };
    const f = freeFlight(BUILT_IN, how);
    expect(f.filter(isEggs)).toHaveLength(1);
    expect(known(f, 1).some(isEggs)).toBe(false);
    const after = freeFlight(BUILT_IN, { ...how, hidden: cats });
    expect(known(after, 0)).toContain(cats);
    // One on board never pushes off the story you're after.
    const trophy = BUILT_IN.guesses[3]!;
    expect(known(freeFlight(BUILT_IN, { ...how, hidden: trophy }), EGGS_FROM).some((s) => s.id === trophy.id)).toBe(true);
  });
  it("isn't told by a free flight the days before, and doesn't tell what's coming up", () => {
    const soon = comingUp(BUILT_IN, FIRST_DAY);
    for (const { f, n } of withOne) {
      if (!n || n >= AHEAD) continue;
      expect(spoils(ofDay(f), soon)).toBe(true);
      // (Nor the stop it's in place of: that's what a new player gets.)
      expect(spoils(ofDay(f).instead!, soon)).toBe(true);
    }
    const warp = flights.slice(1, AHEAD).flatMap(({ f }) => f).find((s) => eggs.some((e) => toldBy(e).includes(s.id)));
    if (warp) expect(spoils(eggs.find((e) => toldBy(e).includes(warp.id))!, soon)).toBe(true);
  });
  it("in December, about the season", () => {
    const xmas = ["2027-12-24", "2027-12-25"].map((d) => ofDay(dailyFlight(BUILT_IN, d)));
    expect(xmas.every((s) => s.months?.includes(12))).toBe(true);
    expect(withOne.filter(({ d }) => d > "2026-12-25" && d < "2027-03-01").every(({ f }) => inSeason(ofDay(f), 1))).toBe(true);
  });
});

describe("what a free flight takes first", () => {
  it("leaves a story that got you alone for a week, and then puts it ahead of the others you've had", () => {
    const list = ["a", "b", "c"].map((id) => ({ id }));
    const met = { a: { n: 1, ok: 1, last: "2027-01-01" }, b: { n: 1, ok: 0, last: "2027-01-09" }, c: { n: 2, ok: 2, last: "2027-01-05" } };
    const on = (today?: string) => inPlayOrder(list, { met, rand: seeded(1), today }).map((s) => s.id);
    expect(on("2027-01-10")).toEqual(["a", "c", "b"]);
    expect(on("2027-01-16")).toEqual(["b", "a", "c"]);
    expect(on()).toEqual(["b", "a", "c"]);
  });
});

describe("a Chicken or Egg on a flight", () => {
  const run = startRun("daily", "2027-01-05", [cats, eggs[1]!], null);
  it("pays like a Troo or Lie, with no gold star and no asking Oo", () => {
    expect([canStar(run), canAsk(run)]).toEqual([false, false]);
    expect(answer(run, true, SCORE.eggs)).toMatchObject({ points: SCORE.claim, times: 1 });
  });
  it("keeps which one you picked when it's left while they shake", () => {
    const kept = readProgress(JSON.stringify(withOpen(EMPTY, lockIn(run, 2))));
    const back = resumed(kept, "daily", "2027-01-05", (id) => storyOf(BUILT_IN, id));
    expect(back?.locked).toEqual([2]);
    expect(back?.stops.map((s) => s.id)).toEqual([cats.id, eggs[1]!.id]);
  });
  it("shows on the day's grid, hatched or not", () => {
    const mark = (ok: boolean) => ({ id: cats.id, kind: "eggs" as const, ok, points: ok ? 100 : 0 });
    expect(gridOf([mark(true), mark(false)])).toBe("🐣⚫");
  });
  it("is kept once met", () => {
    const p = afterStop(EMPTY, cats, true, "2027-01-05");
    expect(p.met[cats.id]).toEqual({ n: 1, ok: 1, last: "2027-01-05", jokes: { own: "2027-01-05" } });
    expect(readProgress(JSON.stringify(p)).met[cats.id]).toEqual(p.met[cats.id]);
    // It comes back with its other joke.
    expect(punched(cats, p.met, "2027-04-05").punch).toBe(cats.back);
  });
});

describe("Chicken or Egg, told to a friend", () => {
  it("asks which came first, without a year, and answers with its number", () => {
    const [a, b] = sidesOf(cats).map((t) => capital(t.name));
    expect(askText(cats)).toBe(`🥚 Which came first?\n1. ${a}\n2. ${b}\n\nTake a guess. No looking it up!`);
    for (const s of eggs) expect(askText(s), s.id).not.toMatch(/\b1[5-9]\d\d\b|\b20\d\d\b/);
    expect(answerText(cats)).toContain(`It’s number ${sidesOf(cats)[0] === cats.first ? 1 : 2}. Cat memes are older than Coke.`);
  });
  it("can be what a friend is dared with", () => {
    const run = { stops: [cats], marks: [{ id: cats.id, kind: "eggs" as const, ok: false, points: 0 }] };
    expect(dareOf(run as never)?.story.id ?? null).toBe(cats.id);
  });
  it("has a place in My Sky like every other story", () => {
    expect(storiesOf(BUILT_IN).filter(isEggs)).toHaveLength(eggs.length);
    expect(of((s) => !TOPIC_IDS.includes(s.topic))).toEqual([]);
  });
});
