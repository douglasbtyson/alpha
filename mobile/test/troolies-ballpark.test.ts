import { describe, expect, it } from "vitest";
import { SWARM, WREATH_AT, WREATH_SEEN, beside, callOf, centerOf, commas, counted, farOff, freeOf, shutAt, inPark, inShort, inWords, leftAt, marksOn, marksPast, nudged, numberAt, onNose, openOf, parkPoints, roundStep, runMs, seedScale, seedsOf, told, wreathScale, wreathSize, wreathsOf, written } from "../src/lib/troolies/ballpark";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { AHEAD, EGGS_FROM, FIRST_DAY, comingUp, dailyFlight, dayAfter, daysBetween, freeFlight, gently, known, monthOf, spoils, steered, type Met } from "../src/lib/troolies/flight";
import { SCORE } from "../src/lib/troolies/game";
import { gridOf } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Guess } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const guesses = BUILT_IN.guesses;
const kitkats = guesses.find((g) => g.id === "kitkat-count")!;

describe("Ballpark's rules", () => {
  it("says what a number counts beside a question that doesn't", () => {
    expect(told({ say: "What did it cost to mail a girl?", n: 53, unit: "cents" })).toBe("53 cents");
    expect(told({ say: "How many cups of water did they order?", n: 18_000, unit: "cups of water" })).toBe("18,000");
    expect(told({ say: "What did a Cheeto sell for?", n: 87_840, unit: "$" })).toBe("$87,840");
  });
  it("counts anything from half to double, and says so of nothing else", () => {
    expect([50, 100, 200].map((x) => inPark(x, 100))).toEqual([true, true, true]);
    expect([49, 201, 1, 10_000].map((x) => inPark(x, 100))).toEqual([false, false, false, false]);
    expect([90, 110].map((x) => onNose(x, 100))).toEqual([true, true]);
    expect([89, 111].map((x) => onNose(x, 100))).toEqual([false, false]);
  });
  it("pays more the closer it is, the most on the nose, and half on the second shot", () => {
    expect(parkPoints(413_793, 413_793, 1)).toBe(SCORE.parkNose);
    expect(parkPoints(430_000, 413_793, 2)).toBe(SCORE.parkNose / 2);
    const paid = [115, 130, 150, 175, 200].map((x) => parkPoints(x, 100, 1));
    expect(paid).toEqual([...paid].sort((a, b) => b - a));
    expect(paid[0]).toBeLessThanOrEqual(SCORE.park);
    expect(paid.at(-1)).toBeGreaterThanOrEqual(100);
    // As far below as above pays the same.
    expect(parkPoints(50, 100, 1)).toBe(parkPoints(200, 100, 1));
    expect([parkPoints(49, 100, 1), parkPoints(5000, 100, 2)]).toEqual([0, 0]);
    for (const x of paid) expect(x % 10).toBe(0);
  });
  it("says which way to go after a first miss, and when it's a long way", () => {
    expect(callOf(10, 100)).toEqual({ up: true, way: false });
    expect(callOf(1000, 100)).toEqual({ up: false, way: false });
    expect(callOf(3, 100)).toEqual({ up: true, way: true });
    expect(callOf(1_000_000, 100)).toEqual({ up: false, way: true });
  });
  it("leaves the second shot what the first didn't rule out, with the answer always in it", () => {
    const s = { from: 1, to: 10_000, n: 300 };
    expect(openOf(s, null)).toEqual([0, 4]);
    expect(openOf(s, 10)[0]).toBeCloseTo(Math.log10(20));
    expect(openOf(s, 5000)[1]).toBeCloseTo(Math.log10(2500));
    for (const g of guesses) {
      for (let v = Math.log10(g.from); v <= Math.log10(g.to); v += 0.05) {
        const said = numberAt(v);
        if (inPark(said, g.n)) continue;
        const [lo, hi] = openOf(g, said);
        expect(lo, `${g.id} after ${said}`).toBeLessThanOrEqual(Math.log10(g.n) + 1e-9);
        expect(hi, `${g.id} after ${said}`).toBeGreaterThanOrEqual(Math.log10(g.n) - 1e-9);
        // And there's still something to drag.
        expect(hi - lo, `${g.id} after ${said}`).toBeGreaterThan(0.25);
        // The dial stays on a shot that's out, and there's nothing to lock in there; but there is where what's open begins, as the number there is shown.
        const [from, to] = freeOf(g, said);
        expect(Math.min(Math.abs(from - Math.log10(said)), Math.abs(to - Math.log10(said)))).toBeLessThan(1e-9);
        expect(shutAt(g, said, Math.log10(said)), `${g.id} after ${said}`).toBe(true);
        expect(shutAt(g, said, Math.log10(numberAt(said < g.n ? lo : hi))), `${g.id} after ${said}`).toBe(false);
      }
    }
  });
});

describe("Ballpark's dial", () => {
  it("stops at whole numbers with two figures that count, never going back as it goes up", () => {
    expect([0, 1, 1.5, 2.6, 5.617, 7.083].map(numberAt)).toEqual([1, 10, 32, 400, 410_000, 12_000_000]);
    let last = 0;
    for (let v = 0; v <= 12; v += 0.003) {
      const n = numberAt(v);
      expect(n).toBeGreaterThanOrEqual(last);
      expect(Number.isInteger(n)).toBe(true);
      expect(Number(n.toPrecision(2))).toBe(n);
      last = n;
    }
  });
  it("moves a little at a time with the arrows, and in round numbers for VoiceOver", () => {
    expect(nudged(1, -1)).toBe(1);
    expect([nudged(1, 1), nudged(45, 1), nudged(410_000, 1), nudged(410_000, -1)]).toEqual([2, 47, 430_000, 390_000]);
    const up = [1];
    while (up.at(-1)! < 1000) up.push(roundStep(up.at(-1)!, 1));
    expect(up).toEqual([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]);
    const down = [1000];
    while (down.at(-1)! > 1) down.push(roundStep(down.at(-1)!, -1));
    expect(down).toEqual([...up].reverse());
    expect([roundStep(340, 1), roundStep(340, -1)]).toEqual([500, 200]);
  });
  it("ticks once at each mark on the ruler", () => {
    const marks = marksOn(kitkats);
    expect(marks.filter((m) => m.big).map((m) => m.label)).toEqual(["1", "10", "100", "1,000", "10,000", "100,000", "1 million", "10 million"]);
    // Going up it passes one mark at a time, just as each comes under the needle.
    marks.forEach((m, i) => {
      expect(marksPast(m.at)).toBe(i);
      if (i) expect(marksPast(m.at - 0.01)).toBe(i - 1);
    });
  });
  it("takes a moment to run on, longer the further it is, but never a long time", () => {
    expect(runMs(0)).toBeLessThan(400);
    expect(runMs(1)).toBeLessThan(runMs(3));
    expect(runMs(9)).toBeLessThanOrEqual(2300);
  });
});

describe("a Ballpark left partway", () => {
  it("picks up where it was: a shot that was locked in is spent, whatever had been shown of it", () => {
    const n = 400;
    expect(leftAt([], n)).toEqual({ missed: null, settled: null });
    // A first shot that's in the ballpark had settled it; one that's out leaves the second.
    expect(leftAt([300], n)).toEqual({ missed: null, settled: 300 });
    expect(leftAt([50], n)).toEqual({ missed: 50, settled: null });
    // The second settles it, right or wrong.
    expect(leftAt([50, 390], n)).toEqual({ missed: 50, settled: 390 });
    expect(leftAt([50, 5000], n)).toEqual({ missed: 50, settled: 5000 });
  });
});

describe("how Ballpark writes a number", () => {
  it("in full up to a million, then in words", () => {
    expect(["0", "999", "1,000", "413,793"]).toEqual([0, 999, 1000, 413_793].map(commas));
    expect(written(413_793, "KitKat bars")).toEqual({ figures: "413,793", word: "", letter: "" });
    expect(written(12_100_000, "$")).toEqual({ figures: "$12.1", word: "million", letter: "M" });
    expect([inWords(30e9), inShort(30e9), inWords(1e12, "$"), inShort(1_100_000, "$")]).toEqual(["30 billion", "30B", "$1 trillion", "$1.1M"]);
    expect([inWords(666.66, "$"), inWords(29.43, "$"), inWords(217.77, "$"), inWords(35, "$")]).toEqual(["$666.66", "$29.43", "$217.77", "$35"]);
  });
  it("says one of a thing as one", () => {
    const one = (unit: string) => counted({ unit }, 1);
    expect(["KitKat bars", "cups of water", "orders a day", "miles an hour", "people", "PlayStation 3s", "robot rabbits"].map(one)).toEqual(["KitKat bar", "cup of water", "order a day", "mile an hour", "person", "PlayStation 3", "robot rabbit"]);
    expect([counted({ unit: "$" }), counted({ unit: "$" }, 1), counted({ unit: "cups of water" }, 7)]).toEqual(["", "", "cups of water"]);
    for (const g of guesses) if (g.unit !== "$") expect(one(g.unit), g.unit).not.toBe(g.unit);
  });
  it("tells how far off you were", () => {
    // (Each dot stays on the line of what's before it.)
    const line = (...all: string[]) => all.join("\u00a0· ");
    expect(beside({ n: 400, unit: "people" }, 300, "Near enough!")).toBe(line("people", "you said 300", "near enough!"));
    expect(beside({ n: 413_793, unit: "KitKat bars" }, 45_000, "")).toBe(line("KitKat bars", "you said 45,000: 9.2 times too low"));
    expect(beside({ n: 12_100_000, unit: "$" }, 12_000_000, "Dead on!")).toBe(line("You said $12 million", "dead on!"));
    // The very number that's on the stamp above it isn't said again.
    expect(beside({ n: 110, unit: "winners" }, 110, "Suspiciously good!")).toBe(line("winners", "suspiciously good!"));
    expect(beside({ n: 12_100_000, unit: "$" }, 12_100_000, "Dead on!")).toBe("Dead on!");
    expect([farOff(45_000, 413_793), farOff(100, 210), farOff(1000, 35), farOff(20, 413_793)]).toEqual(["9.2 times too low", "just too low", "29 times too high", "21,000 times too low"]);
  });
});

describe("the swarm", () => {
  const reach = 150;
  const seeds = seedsOf(7);
  it("has every one of the first hundred in its own place, inside its reach at any number", () => {
    expect(seeds).toHaveLength(SWARM.each);
    for (let i = 0; i < seeds.length; i++) for (let k = 0; k < i; k++) expect(Math.hypot(seeds[i]!.x - seeds[k]!.x, seeds[i]!.y - seeds[k]!.y)).toBeGreaterThan(0.12);
    for (let n = 1; n <= 100; n++) {
      const c = n < 12 ? centerOf(seeds, n) : { x: 0, y: 0 };
      const far = Math.max(...seeds.slice(0, n).map((s) => Math.hypot(s.x + c.x, s.y + c.y))) * seedScale(Math.log10(n), reach);
      expect(far, `${n}`).toBeLessThan(1.12);
    }
  });
  it("shows one of them large, and never draws one larger than it was made", () => {
    expect(seedScale(0, reach) * SWARM.of100 * reach).toBeCloseTo(SWARM.largest);
    for (let v = 0; v < 6; v += 0.1) expect(seedScale(v + 0.1, reach)).toBeLessThanOrEqual(seedScale(v, reach));
  });
  it("brings in a wreath for every half of a power of ten, up to the dial's end, and lets the old ones go", () => {
    expect(WREATH_AT).toHaveLength(WREATH_SEEN.length);
    expect([WREATH_SEEN[0], WREATH_SEEN.at(-1)]).toEqual([0, 0]);
    expect([...WREATH_AT]).toEqual([...WREATH_AT].sort((a, b) => a - b));
    for (const g of guesses) {
      const ws = wreathsOf(g, reach);
      // Something is all the way in at any place past a hundred, right to the end.
      for (let v = Math.max(2.5, Math.log10(g.from)); v <= Math.log10(g.to); v += 0.1) expect(ws.some((w) => Math.abs(v - w.at) <= 0.5), `${g.id} at ${v}`).toBe(true);
      // Not so many that the iPhone would have to draw them all day.
      expect(ws.length, g.id).toBeLessThanOrEqual(19);
      for (const w of ws) expect([w.rows >= 1, w.rows <= 8, w.cols <= 12, w.size >= 6.5]).toEqual([true, true, true, true]);
    }
    expect(wreathScale(0)).toBe(1);
    expect(wreathScale(1)).toBeCloseTo(10 ** -SWARM.shrink);
    expect(wreathSize(6, reach)).toBeLessThan(wreathSize(3, reach));
  });
});

describe("Ballpark's questions", () => {
  const bad = (rule: (g: Guess) => unknown) => guesses.filter(rule).map((g) => g.id);
  it("can each be answered on their dial, and neither start in the ballpark nor sit against its end", () => {
    expect(bad((g) => !Number.isInteger(Math.log10(g.from)) || !Number.isInteger(Math.log10(g.to)))).toEqual([]);
    expect(bad((g) => inPark(g.from, g.n) || inPark(g.to, g.n))).toEqual([]);
    expect(bad((g) => Math.log10(g.to / g.from) < 3 || Math.log10(g.to / g.from) > 8)).toEqual([]);
    // The answers are all over the dial, so there's no place on it that's a good guess.
    const place = guesses.map((g) => Math.log10(g.n / g.from) / Math.log10(g.to / g.from));
    for (const [lo, hi] of [[0, 0.4], [0.4, 0.55], [0.55, 0.7], [0.7, 1]] as const) expect(place.filter((p) => p >= lo && p < hi).length).toBeGreaterThanOrEqual(8);
  });
  it("don't give their number away, in the question or its name", () => {
    const said = (g: Guess) => g.say.match(/\d[\d,.]*\d|\d/g) ?? [];
    expect(bad((g) => said(g).some((x) => Number(x.replace(/,/g, "")) === g.n) || (g.n >= 1e6 && g.say.includes(inWords(g.n))))).toEqual([]);
    expect(bad((g) => !g.say.endsWith("?"))).toEqual([]);
  });
  it("each come from a story that's in the deck, about the same thing", () => {
    expect(bad((g) => !g.of || !storyOf(BUILT_IN, g.of) || storyOf(BUILT_IN, g.of)!.topic !== g.topic)).toEqual([]);
    expect(new Set(guesses.map((g) => g.of)).size).toBe(guesses.length);
    // The joke isn't the same one twice.
    expect(bad((g) => storyOf(BUILT_IN, g.of!)!.punch === g.punch)).toEqual([]);
  });
  it("are never two prices, or two alike, one after the other", () => {
    guesses.slice(1).forEach((g, i) => {
      const before = guesses[i]!;
      expect(g.unit === before.unit, `${before.id}, ${g.id}`).toBe(false);
    });
  });
});

describe("when Ballpark comes up", () => {
  const days = Array.from({ length: 70 }, (_, i) => i).reduce<string[]>((all) => [...all, dayAfter(all.at(-1)!)], [FIRST_DAY]);
  const flights = days.map((d) => dailyFlight(BUILT_IN, d));
  it("is most days, and not every day", () => {
    const with_ = (all: typeof flights) => all.slice(0, 28).filter((f) => f.some((s) => s.kind === "guess")).length;
    expect(with_(flights.map((f) => known(f, EGGS_FROM - 1)))).toBe(24);
    // (On two of its days there's a Chicken or Egg in its place, for whoever has flown a week, and soon after that a Twisted on a third.)
    expect(with_(flights.map((f) => known(f, EGGS_FROM)))).toBe(16);
    expect(with_(flights)).toBe(12);
    expect(flights.every((f) => f.filter((s) => s.kind === "guess").length <= 1)).toBe(true);
  });
  it("never flies near the story its number comes from, the first time through", () => {
    const near: string[] = [];
    flights.slice(0, 55).forEach((f, i) => {
      for (const g of f) if (g.kind === "guess") for (let k = Math.max(0, i - 5); k <= i + 5; k++) if (flights[k]!.some((s) => s.id === g.of)) near.push(`${g.id}, day ${i}: its story is on day ${k}`);
    });
    expect(near).toEqual([]);
  });
  it("never flies with it, on any day or any free flight", () => {
    const together = (f: readonly { id: string; kind: string }[]) => f.some((g) => g.kind === "guess" && f.some((s) => s.id === (g as Guess).of));
    expect(flights.some(together)).toBe(false);
    for (let n = 0; n < 300; n++) expect(together(freeFlight(BUILT_IN, { met: {}, month: 3, rand: seeded(n) }))).toBe(false);
    // Not on one steered toward a corner of the sky, nor on one with a story hidden on it that you're after.
    const month = 4;
    const after = [undefined, ...guesses.filter((g) => g.of), ...guesses.flatMap((g) => (g.of ? [storyOf(BUILT_IN, g.of)!] : []))];
    for (const topic of TOPIC_IDS) {
      for (let n = 0; n < 60; n++) {
        const how = { met: {}, month, rand: seeded(n * 31 + 1) };
        const hidden = after[(n * 7 + topic.length) % after.length];
        const dealt = freeFlight(BUILT_IN, { ...how, hidden });
        expect(together(dealt), `${topic} ${n} ${hidden?.id}`).toBe(false);
        expect(together(steered(dealt, BUILT_IN, topic, how)), `${topic} ${n} ${hidden?.id}`).toBe(false);
      }
    }
  });
  it("isn't given away by a free flight the days before, or the other way around", () => {
    const soon = comingUp(BUILT_IN, FIRST_DAY);
    const on = flights.slice(0, AHEAD).flat().find((s): s is Guess => s.kind === "guess")!;
    expect(spoils(storyOf(BUILT_IN, on.of!)!, soon)).toBe(true);
    const ahead = flights.slice(0, AHEAD).flat().find((s) => guesses.some((g) => g.of === s.id));
    if (ahead) expect(spoils(guesses.find((g) => g.of === ahead.id)!, soon)).toBe(true);
  });
  it("isn't back within a week, however many free flights you take in a day", () => {
    const met: Record<string, Met> = {};
    const rand = seeded(100);
    for (let i = 0, today = FIRST_DAY; i < 10; i++, today = dayAfter(today)) {
      const soon = comingUp(BUILT_IN, today, met);
      for (let n = 0; n < 4; n++) {
        const flown = freeFlight(BUILT_IN, { met, month: monthOf(today), today, day: today, soon, rand });
        for (const s of flown) {
          const last = met[s.id]?.last;
          if (s.kind === "guess") expect(last ? daysBetween(last, today) : AHEAD, `${s.id} on ${today}`).toBeGreaterThanOrEqual(AHEAD);
          met[s.id] = { n: 1, ok: 1, last: today };
        }
      }
      for (const s of dailyFlight(BUILT_IN, today, null, met)) met[s.id] = { n: 1, ok: 1, last: today };
    }
  });
  it("stays out of the very first flight", () => {
    for (const f of flights.slice(0, 14)) expect(gently(f).some((s) => s.kind === "guess")).toBe(false);
  });
});

describe("Ballpark, told to a friend", () => {
  it("asks the question with its one rule, and never the number", () => {
    const ask = askText(kitkats);
    expect(ask).toContain(kitkats.say);
    expect(ask).toContain("half to double");
    expect(ask).not.toContain("413");
    expect(answerText(kitkats)).toContain("413,793 KitKat bars");
    const toilet = guesses.find((g) => g.id === "gold-toilet-price")!;
    expect(answerText(toilet)).toContain("$12.1 million");
  });
  it("shows on the day's grid: on the nose, in the ballpark, or missed", () => {
    const mark = (ok: boolean, off: number) => ({ id: "g", kind: "guess" as const, ok, points: 0, off });
    expect(gridOf([mark(true, 0), mark(true, 1), mark(true, 2), mark(false, 2)])).toBe("🎯⚾⚾⚫");
  });
  it("can be what a friend is dared with", () => {
    const run = { stops: [kitkats], marks: [{ id: kitkats.id, kind: "guess" as const, ok: false, points: 0, off: 2 }] };
    expect(dareOf(run as never)?.story.id ?? null).toBe(kitkats.id);
  });
  it("knows every story by its name", () => {
    expect(new Set(storiesOf(BUILT_IN).map((s) => s.id)).size).toBe(storiesOf(BUILT_IN).length);
  });
});
