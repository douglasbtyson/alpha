import { describe, expect, it } from "vitest";
import { BUILT_IN, flipped, idOf, storyOf, tellingOf, toldAs } from "../src/lib/troolies/deck";
import { TILE, asFib, bent, chunksOf, fibIn, fibSize, fibsOf, firstTap, laidOut, mended, partsOf, type Chunk } from "../src/lib/troolies/fib";
import { EGGS_FROM, FIB_FROM, FIRST_DAY, comingUp, dailyFlight, dayAfter, freeFlight, gently, known, steered } from "../src/lib/troolies/flight";
import { SCORE, answer, canAsk, canStar, fibPoints, lockIn, startRun, stopDone } from "../src/lib/troolies/game";
import { layoutFor } from "../src/lib/troolies/layout";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import { FISHY_FOR, planetOf } from "../src/lib/troolies/days";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Fib } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const fibs = fibsOf(BUILT_IN);
const fish = fibs.find((f) => f.id === "goldfish-drivers")!;
const find = (id: string) => storyOf(BUILT_IN, id);
const bits = (f: Fib) => f.parts.filter((p) => p.bit);

describe("a sentence with a fib in it", () => {
  it("is written with its bits in brackets, the bent one with what's so after a bar", () => {
    const parts = partsOf("A [Dutch] town has a [doorbell] for [ducks|fish].");
    expect(parts).toEqual([{ text: "A " }, { text: "Dutch", bit: true }, { text: " town has a " }, { text: "doorbell", bit: true }, { text: " for " }, { text: "fish", bit: true, fib: "ducks" }, { text: "." }]);
    expect(bent(parts)).toBe("A Dutch town has a doorbell for ducks.");
    expect(mended(parts)).toBe("A Dutch town has a doorbell for fish.");
    expect(fibIn(parts)).toEqual({ said: "ducks", so: "fish" });
  });
  it("is another telling of a Troo or Lie: the same story, kept under the same name", () => {
    const claim = BUILT_IN.claims.find((s) => s.id === fish.id)!;
    expect(fish).toMatchObject({ kind: "fib", id: claim.id, emoji: claim.emoji, story: claim.story, source: claim.source, topic: claim.topic, level: claim.level });
    expect(fish.of).toBe(claim);
    expect(fish.say).toBe(mended(fish.parts));
    // Nothing of the claim's own answer is left on it.
    for (const own of ["troo", "trick", "sounds", "fun", "flip", "ours", "fib"]) expect(fish).not.toHaveProperty(own);
    expect(asFib(flipped(claim))!.of).toBe(claim);
    expect(asFib(BUILT_IN.claims.find((s) => !s.fib)!)).toBeNull();
    // Told and kept, and found again.
    expect(tellingOf(fish)).toBe("goldfish-drivers*");
    expect([idOf("goldfish-drivers*"), idOf("goldfish-drivers~"), idOf("goldfish-drivers")]).toEqual(Array(3).fill("goldfish-drivers"));
    expect(toldAs("goldfish-drivers*", find)).toEqual(fish);
    expect(toldAs("goldfish-drivers", find)).toBe(claim);
    // One that no longer has a fib is let go, with the flight it was on.
    expect(toldAs(`${BUILT_IN.claims.find((s) => !s.fib)!.id}*`, find)).toBeNull();
  });
  it("pays in full on the first tap, and half on the second", () => {
    expect([fibPoints(1), fibPoints(2)]).toEqual([SCORE.fib, SCORE.fib / 2]);
    expect(gridOf([{ id: "a", kind: "fib", ok: true, points: 200, off: 1 }, { id: "b", kind: "fib", ok: true, points: 100, off: 2 }, { id: "c", kind: "fib", ok: false, points: 0, off: 2 }])).toBe("🔧🔧⚫");
  });
  it("has no gold star and no asking Oo: those are for a Troo or Lie", () => {
    const run = startRun("free", FIRST_DAY, [fish]);
    expect(canStar(run)).toBe(false);
    expect(canAsk(run)).toBe(false);
  });
});

describe("a first tap", () => {
  it("on a true bit is kept: leaving and coming back isn't another one", () => {
    const at = fish.parts.findIndex((p) => p.text === "drive");
    const fib = fish.parts.findIndex((p) => p.fib);
    expect(firstTap(fish.parts, undefined)).toBeNull();
    expect(firstTap(fish.parts, at + 1)).toBe(at);
    // Nothing that can't have been one counts as one: the words between, the fib itself, a piece that isn't there.
    expect([0, 1, fib + 1, 99].map((kept) => firstTap(fish.parts, kept))).toEqual([null, null, null, null]);

    const run = lockIn(startRun("daily", FIRST_DAY, [fish]), at + 1);
    const kept = readProgress(JSON.stringify(withOpen(EMPTY, run))).open.daily!;
    expect(kept.ids).toEqual(["goldfish-drivers*"]);
    expect(kept.locked).toEqual([at + 1]);
    expect(resumed(withOpen(EMPTY, run), "daily", FIRST_DAY, find)).toEqual(run);
    // And it's gone with the stop.
    expect(stopDone(run, { ok: true, points: 100, off: 2 }).locked).toEqual([]);
  });
  it("found, it counts for the story like any other answer", () => {
    const run = startRun("daily", FIRST_DAY, [fish]);
    const out = answer(run, true, fibPoints(2));
    expect(out).toMatchObject({ points: SCORE.fib / 2, times: 1 });
    const p = afterStop(EMPTY, fish, true, FIRST_DAY, { off: 2 });
    expect(p.met).toEqual({ "goldfish-drivers": { n: 1, ok: 1, last: FIRST_DAY, jokes: { own: FIRST_DAY } } });
    // No trick to have seen through, and no exact year.
    expect([p.tricks, p.exacts]).toEqual([{}, 0]);
  });
});

describe("how it's laid out", () => {
  /** What FibRound.tsx makes room for, on each iPhone the app runs on. */
  const phones = ([[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 50, 34], [393, 852, 59, 34], [402, 874, 62, 34], [430, 932, 59, 34]] as const).map(([w, h, top, bottom]) => {
    const l = layoutFor({ w, h, top, bottom });
    const pad = l.small ? 13 : 17;
    const paneW = l.cw - (l.small ? 24 : 30);
    const roomTop = l.route + (l.small ? 12 + 44 + 7 + 42 + 8 : 20 + 54 + 12 + 52 + 14);
    return { name: `${w}×${h}`, width: paneW - 2 * pad, height: l.next.y + l.next.h - (l.small ? 8 : 18) - roomTop - 2 * pad, sizes: Array.from({ length: l.small ? 10 : 16 }, (_, i) => (l.small ? 25 : 31) - i) };
  });
  const words = (lines: Chunk[][]) => lines.map((line) => line.map((chunk) => chunk.map((b, i) => (b.split === "end" && i === 0 ? b.text : b.text)).join("")).join(" ")).join(" ");
  it("shows every sentence whole, large enough to read, on every iPhone, bent and mended", () => {
    for (const { name, width, height, sizes } of phones) {
      for (const f of fibs) {
        const size = fibSize(f.parts, width, height, sizes);
        expect(size, `${f.id} on ${name}`).toBeGreaterThanOrEqual(17);
        for (const fixed of [false, true]) {
          const lines = laidOut(f.parts, width, size, fixed);
          expect(words(lines), `${f.id} on ${name}`).toBe(fixed ? mended(f.parts) : bent(f.parts));
          expect(lines.length * TILE.lead * size, `${f.id} on ${name}`).toBeLessThanOrEqual(height);
          expect(lines.length, `${f.id} on ${name}`).toBeLessThanOrEqual(8);
        }
      }
    }
  });
  it("keeps a tile in one piece, with what's written up against it, unless it's too long for a line", () => {
    const parts = partsOf("It was [red], and [a very long bit that goes on|short].");
    expect(chunksOf(parts, 40, false)).toEqual([[{ text: "It" }], [{ text: "was" }], [{ text: "red", bit: 1 }, { text: "," }], [{ text: "and" }], [{ text: "a very long bit that goes on", bit: 3 }, { text: "." }]]);
    const cut = chunksOf(parts, 10, false);
    expect(cut.slice(-2)).toEqual([[{ text: "a very long bit", bit: 3, split: "start" }], [{ text: "that goes on", bit: 3, split: "end" }, { text: "." }]]);
    expect(chunksOf(parts, 10, true).at(-1)).toEqual([{ text: "short", bit: 3 }, { text: "." }]);
    // Hardly any of the game's are, even on the smallest iPhone.
    const { width, height, sizes } = phones[0]!;
    const inTwo = fibs.filter((f) => laidOut(f.parts, width, fibSize(f.parts, width, height, sizes), false).flat(2).some((b) => b.split));
    expect(inTwo.length).toBeLessThanOrEqual(3);
  });
  it("breaks into even lines, as few as it takes", () => {
    const lines = laidOut(partsOf("One two three four five six [seven] eight."), 100, 10, false);
    const lengths = lines.map((line) => line.flat().map((b) => b.text).join(" ").length);
    expect(lines.length).toBe(Math.ceil(lengths.reduce((a, b) => a + b, 0) / 18));
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(6);
  });
});

describe("the sentences", () => {
  it("each have one fib among three or four bits, and fit", () => {
    expect(fibs.length).toBeGreaterThanOrEqual(43);
    for (const f of fibs) {
      const claim = BUILT_IN.claims.find((s) => s.id === f.id)!;
      expect(bits(f).filter((p) => p.fib !== undefined), f.id).toHaveLength(1);
      expect([3, 4], f.id).toContain(bits(f).length);
      expect(bent(f.parts).length, f.id).toBeLessThanOrEqual(120);
      expect(mended(f.parts).length, f.id).toBeLessThanOrEqual(120);
      expect(claim.fib!.say.match(/[[\]|]/g)!.join(""), f.id).toBe(bits(f).map((p) => (p.fib ? "[|]" : "[]")).join(""));
      for (const said of [bent(f.parts), mended(f.parts), f.punch]) {
        expect(said, f.id).toMatch(/^[A-Z0-9“]/);
        expect(said, f.id).toMatch(/[.!?”]$/);
        expect(said, f.id).not.toMatch(/ {2}|["']| [.,]|—|–/);
      }
      expect(f.punch.length, f.id).toBeLessThanOrEqual(48);
      const { said, so } = fibIn(f.parts);
      expect(said.toLowerCase(), f.id).not.toBe(so.toLowerCase());
      // An article doesn't give it away: "a [car|telescope]" would be fine, "an [car|asteroid]" wouldn't.
      const before = f.parts[f.parts.findIndex((p) => p.fib) - 1]?.text ?? "";
      const vowel = (w: string) => /^[aeiou]/i.test(w.replace(/^[^a-z0-9]+/i, ""));
      if (/\ban? $/i.test(before)) for (const w of [said, so]) expect(/\ban $/i.test(before), `${f.id}: ${before}${w}`).toBe(vowel(w));
    }
    // Not one a story's own ending would give away: a line that isn't for this telling has one of its own.
    for (const s of BUILT_IN.claims) if (s.fib?.punch) expect(s.fib.punch, s.id).not.toBe(s.punch);
  });
  it("never has the fib in the same place too often, or twice in a row", () => {
    const at = fibs.map((f) => bits(f).findIndex((p) => p.fib));
    for (const place of [0, 1, 2, 3]) {
      const share = at.filter((x) => x === place).length / at.length;
      expect(share, `place ${place + 1}`).toBeGreaterThan(0.15);
      expect(share, `place ${place + 1}`).toBeLessThan(0.35);
    }
    expect(at.filter((x, i) => i && x === at[i - 1])).toEqual([]);
  });
  it("isn't the only bit of its kind: nothing about how a tile is written says which one is bent", () => {
    // Its length: as often longer than the others as shorter.
    const longer = fibs.map((f) => {
      const { said } = fibIn(f.parts);
      const rest = bits(f).filter((p) => !p.fib).map((p) => p.text.length);
      return said.length > rest.reduce((a, b) => a + b, 0) / rest.length;
    });
    const share = longer.filter(Boolean).length / longer.length;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
    // A number on it: one is the lie about as often as any other tile. (A player once found that it never was.)
    const number = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundreds?|thousands?|half|first|second|third)\b/i;
    const numbers = fibs.flatMap((f) => bits(f).filter((p) => number.test(p.fib ?? p.text)));
    const bentOnes = numbers.filter((p) => p.fib).length / numbers.length;
    expect(bentOnes).toBeGreaterThan(0.22);
    expect(bentOnes).toBeLessThan(0.42);
  });
});

describe("where it flies", () => {
  const days = Array.from({ length: 42 }, (_, i) => i).reduce<string[]>((a) => [...a, a.length ? dayAfter(a.at(-1)!) : FIRST_DAY], []);
  // (Before Chicken or Eggs, which take its place on Mercury's days.)
  const flights = days.map((d) => ({ d, f: known(dailyFlight(BUILT_IN, d), EGGS_FROM - 1) }));
  it("one a day but on Thor's Day, another one each time, never beside its own Ballpark or another of its topic", () => {
    const flown: string[] = [];
    for (const { d, f } of flights) {
      // (On Venus it's yours to bend.)
      const on = f.filter((s) => s.kind === (planetOf(d).id === "venus" ? "bend" : "fib"));
      expect(on.length, d).toBe(planetOf(d).id === "jupiter" ? 0 : 1);
      for (const s of on) {
        flown.push(s.id);
        expect(f.some((x) => x.kind === "guess" && x.of === s.id), d).toBe(false);
        expect(f.filter((x) => x.kind === "claim" && x.topic === s.topic && !x.months), d).toEqual([]);
        expect(f.indexOf(s), d).toBeGreaterThan(0);
      }
    }
    expect(new Set(flown).size).toBe(flown.length);
  });
  it("never as a Troo or Lie on a day's flight: that would tell it", () => {
    for (const { d, f } of flights) for (const s of f) if (s.kind === "claim") expect(s.fib, d).toBeUndefined();
  });
  it("on somebody's third flight at the earliest, and on the fourth when the third has a Smells Fishy: one new kind of stop at a time", () => {
    expect(FIB_FROM).toBe(2);
    let waited = 0;
    for (const d of days) {
      const f = dailyFlight(BUILT_IN, d);
      const newKinds = (flights: number) => known(f, flights).filter((s) => s.kind === "fib" || s.kind === "fishy" || s.kind === "bend").map((s) => s.kind);
      const { id } = planetOf(d);
      expect(newKinds(1), d).toEqual([]);
      expect(newKinds(2), d).toHaveLength(1);
      expect(newKinds(2), d).toEqual(FISHY_FOR[id] !== undefined ? ["fishy"] : id === "venus" ? ["bend"] : ["fib"]);
      if (FISHY_FOR[id] !== undefined && id !== "jupiter") {
        waited++;
        expect([...newKinds(3)].sort(), d).toEqual(["fib", "fishy"]);
      }
    }
    expect(waited).toBe(6);
  });
  it("not on a first flight, whose story is then told as the Troo or Lie it also is", () => {
    for (const { d, f } of flights.slice(0, 14)) {
      expect(gently(f).map((s) => s.kind), d).not.toContain("fib");
      const fib = f.find((s): s is Fib => s.kind === "fib");
      if (fib) expect(gently(f), d).toContain(fib.of);
    }
  });
  it("on a free flight, one that isn't also a Troo or Lie there, and none the coming days have", () => {
    for (let seed = 1; seed < 40; seed++) {
      const soon = comingUp(BUILT_IN, FIRST_DAY);
      const stops = freeFlight(BUILT_IN, { met: {}, month: 1, rand: seeded(seed), soon });
      expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
      for (const s of stops) if (s.kind === "fib") expect(soon.get(s.id) ?? 99).toBeGreaterThanOrEqual(7);
      // One that has a fib to fix isn't given away as a Troo or Lie before it has flown.
      for (const s of stops) if (s.kind === "claim") expect(s.fib, s.id).toBeUndefined();
    }
  });
  it("still has its stops on every topic, with a Troo or Lie where there's none to fix", () => {
    for (const topic of TOPIC_IDS) {
      const how = { met: {}, month: 1, rand: seeded(3) };
      const stops = steered(freeFlight(BUILT_IN, how), BUILT_IN, topic, how);
      expect(stops.length, topic).toBe(8);
      expect(new Set(stops.map((s) => s.id)).size, topic).toBe(8);
    }
  });
});

describe("sharing one", () => {
  it("asks which bit is the lie, and says neither that nor what's so", () => {
    for (const f of fibs) {
      const { said, so } = fibIn(f.parts);
      const ask = askText(f);
      expect(ask, f.id).toMatch(/^🔧 One bit of this is a lie\. Which one\?\n“/);
      expect(ask, f.id).not.toContain(mended(f.parts));
      const told = answerText(f);
      expect(told, f.id).toContain("The lie was “");
      for (const word of [said, so]) expect(told.replace(/[“”‘’]/g, ""), f.id).toContain(word.replace(/[“”‘’]/g, "").replace(/\.$/, ""));
      expect(told, f.id).toContain(f.punch);
      expect(told, f.id).not.toMatch(/\.\.|”\.”|\.’\.”/);
    }
  });
  it("is what goes out when it's the one that fooled you", () => {
    const run = { stops: [fish], marks: [{ id: fish.id, kind: "fib" as const, ok: false, points: 0, off: 2 }] };
    expect(dareOf(run)).toEqual({ story: fish, got: true });
  });
});
