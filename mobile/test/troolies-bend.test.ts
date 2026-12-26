import { describe, expect, it } from "vitest";
import { SLIPS, asBend, bendsOf, bentAt, echoed, foldedUnder, howItWorks, lieSize, slipOf, toldSoFar, unheard, widest } from "../src/lib/troolies/bend";
import { planetOf, ruleAt } from "../src/lib/troolies/days";
import { BUILT_IN, flipped, idOf, storyOf, tellingOf, toldAs } from "../src/lib/troolies/deck";
import { TILE, asFib, bent, fibSize, fibsOf, laidOut, mended } from "../src/lib/troolies/fib";
import { BEND_FROM, FIB_FROM, FIRST_DAY, dailyFlight, dayAfter, freeFlight, gently, known, steered } from "../src/lib/troolies/flight";
import { answer, canAsk, canStar, fibPoints, lockIn, startRun, stopDone } from "../src/lib/troolies/game";
import { LANDINGS, landingLine } from "../src/lib/troolies/landings";
import { LIGHTER, layoutFor, lineSize, lineWidth, wordWidth } from "../src/lib/troolies/layout";
import { LINES } from "../src/lib/troolies/lines";
import { asTold } from "../src/lib/troolies/pass";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { quoted } from "../src/lib/troolies/quotes";
import { answerText, askText, asYours, dareOf } from "../src/lib/troolies/share";
import { rumorLine } from "../src/lib/troolies/taglines";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Bend } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const bends = BUILT_IN.claims.flatMap((s) => asBend(s) ?? []);
const whales = bends.find((b) => b.id === "salmon-hats")!;
const find = (id: string) => storyOf(BUILT_IN, id);
const bits = (b: Bend) => b.parts.filter((p) => p.bit);
const at = (text: string) => whales.parts.findIndex((p) => p.text === text);

describe("a sentence to bend", () => {
  it("is written with its bits in brackets: the lie, what's so, and what Oo says to it", () => {
    const parts = bendsOf("A [red|blue|Red? Never.] dog in [Rome|Paris|map: I was there.].");
    expect(parts).toEqual([{ text: "A " }, { text: "blue", bit: true, fib: "red", oo: "Red? Never." }, { text: " dog in " }, { text: "Paris", bit: true, fib: "Rome", oo: "I was there.", slip: "map" }, { text: "." }]);
    expect(slipOf(parts)).toBe(3);
    expect(bent(bentAt(parts, null))).toBe("A blue dog in Paris.");
    expect(bent(bentAt(parts, 3))).toBe("A blue dog in Rome.");
    // On its answer card only the one that was told is struck out.
    expect(bentAt(parts, 3).filter((p) => p.fib)).toEqual([{ text: "Paris", bit: true, fib: "Rome" }]);
    expect(mended(bentAt(parts, 1))).toBe("A blue dog in Paris.");
    // A joke has a plainer lie behind it, and a bit may go by other names: that's for Pass the Lie.
    expect(bendsOf("A [red|blue|Red? Never.|gray] dog.", [["navy"]])[1]).toEqual({ text: "blue", bit: true, fib: "red", oo: "Red? Never.", plain: "gray", same: ["navy"] });
  });
  it("has what Oo would have said to the lies you didn't tell, one tap away", () => {
    for (const b of bends) {
      const works = slipOf(b.parts);
      const odd = b.parts.flatMap((p, i) => (p.bit && i !== works ? [i] : []));
      // Told the one that works at once: the other two. After one that was caught: the third.
      const both = unheard(b.parts, [works, null]);
      expect(new Set(both), b.id).toEqual(new Set(odd.map((i) => b.parts[i])));
      expect(both[0]!.text.length, b.id).toBeLessThanOrEqual(both[1]!.text.length);
      expect(unheard(b.parts, [works, odd[0]!]).map((p) => p.fib), b.id).toEqual([b.parts[odd[1]!]!.fib]);
      // By the word they saw, on one line of the card of any iPhone but the smallest (its letters are 15 points).
      const title = foldedUnder(both, true);
      expect(title, b.id).toMatch(/^What if you’d bent “[^“”]+[^“”.]”\?$/);
      expect(title, b.id).toContain(both[0]!.text.replace(/[“”.]/g, ""));
      expect(lineWidth(title) * 15 * LIGHTER, title).toBeLessThan(330);
    }
    expect(foldedUnder([whales.parts[slipOf(whales.parts)]!], false)).toBe("What would’ve worked");
    expect(foldedUnder([], true)).toBe("What would’ve worked");
  });
  it("is another telling of a Troo or Lie, all of it true, kept under the same name", () => {
    const claim = BUILT_IN.claims.find((s) => s.id === whales.id)!;
    expect(whales).toMatchObject({ kind: "bend", id: claim.id, emoji: claim.emoji, story: claim.story, source: claim.source, topic: claim.topic, level: claim.level });
    expect(whales.of).toBe(claim);
    expect(whales.say).toBe(mended(asFib(claim)!.parts));
    for (const own of ["troo", "trick", "sounds", "fun", "flip", "ours", "fib"]) expect(whales).not.toHaveProperty(own);
    expect(asBend(flipped(claim))!.of).toBe(claim);
    expect(asBend(BUILT_IN.claims.find((s) => !s.fib && !s.bend)!)).toBeNull();
    expect(tellingOf(whales)).toBe("salmon-hats^");
    expect(idOf("salmon-hats^")).toBe("salmon-hats");
    expect(toldAs("salmon-hats^", find)).toEqual(whales);
    expect(toldAs(`${BUILT_IN.claims.find((s) => !s.fib)!.id}^`, find)).toBeNull();
  });
  it("is said back by Oo: asked about when it's having none of it, sworn to when it is", () => {
    expect([echoed("pants", false), echoed("San Diego", true), echoed("“Sorry.”", false), echoed("1 in 10", true), echoed("1890s", true)]).toEqual(["PANTS?", "SAN DIEGO.", "SORRY?", "1 IN 10.", "1890s."]);
  });
});

describe("telling one", () => {
  it("pays in full the first time, and half the second", () => {
    expect([fibPoints(1), fibPoints(2)]).toEqual([200, 100]);
    expect(gridOf([{ id: "a", kind: "bend", ok: true, points: 200, off: 1 }, { id: "b", kind: "bend", ok: false, points: 0, off: 2 }])).toBe("🤥⚫");
    const run = startRun("free", FIRST_DAY, [whales]);
    expect([canStar(run), canAsk(run)]).toEqual([false, false]);
  });
  it("can't be taken back: left while Oo is listening, it's told again", () => {
    const [odd, dull, other] = [at("killer whales"), at("Seattle"), at("hats")];
    expect(toldSoFar(whales.parts, [])).toEqual({ caught: null, telling: null });
    // The first one: still being told, whether or not it gets by.
    expect(toldSoFar(whales.parts, [dull + 1])).toEqual({ caught: null, telling: dull });
    expect(toldSoFar(whales.parts, [odd + 1])).toEqual({ caught: null, telling: odd });
    // Kept once more when Oo has had its say: caught, and on to another.
    expect(toldSoFar(whales.parts, [odd + 1, odd + 1])).toEqual({ caught: odd, telling: null });
    expect(toldSoFar(whales.parts, [odd + 1, odd + 1, other + 1])).toEqual({ caught: odd, telling: other });
    expect(toldSoFar(whales.parts, [odd + 1, odd + 1, dull + 1])).toEqual({ caught: odd, telling: dull });
    // What can't have been one doesn't count as one.
    expect(toldSoFar(whales.parts, [0, 1, 99])).toEqual({ caught: null, telling: null });

    const run = lockIn(startRun("daily", FIRST_DAY, [whales]), odd + 1);
    expect(readProgress(JSON.stringify(withOpen(EMPTY, run))).open.daily!.ids).toEqual(["salmon-hats^"]);
    expect(resumed(withOpen(EMPTY, run), "daily", FIRST_DAY, find)).toEqual(run);
    expect(lockIn(run, dull + 1).locked).toEqual([odd + 1, dull + 1]);
    expect(stopDone(run, { ok: true, points: 100, off: 2 }).locked).toEqual([]);
  });
  it("tells you the story either way: it never counts as one that fooled you, nor as one you got even with", () => {
    const run = startRun("daily", FIRST_DAY, [whales]);
    expect(answer(run, true, fibPoints(1))).toMatchObject({ points: 200, times: 1 });
    for (const ok of [true, false]) {
      const p = afterStop(EMPTY, whales, ok, FIRST_DAY, { off: 2 });
      expect(p.met).toEqual({ "salmon-hats": { n: 1, ok: 1, last: FIRST_DAY, jokes: { own: FIRST_DAY } } });
      expect([p.tricks, p.exacts, p.weeks]).toEqual([{}, 0, EMPTY.weeks]);
    }
    const fooled = { ...EMPTY, met: { "salmon-hats": { n: 1, ok: 0, last: FIRST_DAY } } };
    expect(afterStop(fooled, whales, true, "2027-01-08").weeks).toEqual(EMPTY.weeks);
  });
  it("a lie Oo bought makes the rounds for three days: it told everyone, everyone says so, and only then does it look it up", () => {
    const told = afterStop(EMPTY, whales, true, "2027-01-08", { off: 1 });
    const kept = readProgress(JSON.stringify(told)).rumor;
    expect(kept).toEqual({ id: "salmon-hats", day: "2027-01-08" });
    expect(["08", "09", "10", "11", "12"].map((d) => rumorLine(kept, `2027-01-${d}`))).toEqual([null, "I told everyone “San Diego.”", "Everyone says “San Diego.”", "Wait. It was “Seattle”?", null]);
    // One it caught both times isn't passed on, and the last one that got by still is; nor does anything else you get right start one.
    expect(afterStop(told, whales, false, "2027-01-15", { off: 2 }).rumor).toEqual(kept);
    expect(afterStop(EMPTY, BUILT_IN.claims[0]!, true, "2027-01-08").rumor).toBeNull();
    expect(rumorLine(null, "2027-01-09")).toBeNull();
    expect(rumorLine({ id: "gone", day: "2027-01-08" }, "2027-01-09")).toBeNull();
    for (const bad of [{ id: 3, day: "2027-01-08" }, { id: "salmon-hats", day: "Friday" }, "salmon-hats", 7]) expect(readProgress(JSON.stringify({ ...told, rumor: bad })).rumor).toBeNull();
    // On one line of the smallest iPhone, whichever lie it was, with the text as large as it lets itself be, and still easy to read.
    for (const { id } of fibsOf(BUILT_IN)) for (const today of ["2027-01-09", "2027-01-10", "2027-01-11"]) {
      const line = rumorLine({ id, day: "2027-01-08" }, today)!;
      const size = lineSize(line, (320 - 24) / 1.15, 16.5, 13);
      expect(size, line).toBeGreaterThan(13);
      expect(lineWidth(line) * size * 1.15 * LIGHTER, line).toBeLessThanOrEqual(320 - 16);
    }
  });
  it("landed with only that one wrong, the landing knows what it was", () => {
    const [other] = BUILT_IN.trios;
    const run = { ...startRun("free", FIRST_DAY, [other!, whales]), marks: [{ id: other!.id, kind: "trio" as const, ok: true, points: 200 }, { id: whales.id, kind: "bend" as const, ok: false, points: 0, off: 2 }], at: 2 };
    for (let nth = 0; nth < 6; nth++) expect(LANDINGS.honest).toContain(landingLine(run, nth));
  });
});

describe("how it's laid out", () => {
  /** What BendRound.tsx makes room for, on each iPhone the app runs on, and an iPad. */
  const phones = ([[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 50, 34], [393, 852, 59, 34], [402, 874, 62, 34], [430, 932, 59, 34], [820, 1180, 24, 20]] as const).map(([w, h, top, bottom]) => {
    const l = layoutFor({ w, h, top, bottom });
    const pad = l.small ? 13 : 17;
    const paneW = l.cw - (l.small ? 24 : 30);
    const roomTop = l.route + (l.small ? 12 + 44 + 7 + 56 + 8 : 40 + 54 + 12 + 74 + 14);
    return { name: `${w}×${h}`, l, width: paneW - 2 * pad, height: l.next.y - (l.small ? 10 : 18) - roomTop - (l.small ? 24 : 32) - 2 * pad, sizes: Array.from({ length: l.small ? 10 : 16 }, (_, i) => (l.small ? 25 : 31) - i) };
  });
  it("shows every sentence whole on every iPhone, no tile of it in two, whichever sides are up", () => {
    for (const { name, width, height, sizes } of phones) {
      for (const b of bends) {
        const sides = widest(b.parts);
        const size = fibSize(sides, width, height, sizes);
        const lines = laidOut(sides, width, size, true);
        expect(size, `${b.id} on ${name}`).toBeGreaterThanOrEqual(17);
        expect(lines.length * TILE.lead * size, `${b.id} on ${name}`).toBeLessThanOrEqual(height);
        expect(lines.flat(2).filter((x) => x.split), `${b.id} on ${name}`).toEqual([]);
        // Every tile is there, once, by the place it has in the sentence.
        expect(lines.flat(2).flatMap((x) => (x.bit === undefined ? [] : [x.bit])), `${b.id} on ${name}`).toEqual(b.parts.flatMap((p, i) => (p.bit ? [i] : [])));
      }
    }
  });
  it("doesn't show by a tile's width that there's a longer lie behind it, and the lie can still be read", () => {
    const ratio = bends.flatMap((b) => bits(b).map((p) => widest([p])[0]!.em! / lineWidth(p.text)));
    expect(ratio.filter((r) => r > 1.5).length).toBeLessThanOrEqual(4);
    expect(Math.max(...ratio)).toBeLessThan(2);
    for (const { name, width, height, sizes } of phones) for (const b of bends) for (const p of bits(b)) expect(fibSize(widest(b.parts), width, height, sizes) * lieSize(p), `${p.fib} on ${name}`).toBeGreaterThan(12);
    // Set as large as the rest wherever it's no longer than what's so.
    expect(lieSize({ text: "killer whales", bit: true, fib: "seals" })).toBe(1);
  });
  it("has room for what Oo says, on one line, large enough to read", () => {
    const { l } = phones[0]!;
    const room = l.cw - 32 - 28;
    for (const b of bends) for (const p of bits(b)) expect(Math.min(21, room / wordWidth(echoed(p.fib!, Boolean(p.slip)))), `${b.id}: ${p.fib}`).toBeGreaterThanOrEqual(14);
  });
});

describe("the sentences", () => {
  it("are Fix the Fib's, with the truth in, and as many again for Pass the Lie alone, which goes through seven a game", () => {
    expect(bends.filter((b) => b.of.fib).map((b) => b.id)).toEqual(fibsOf(BUILT_IN).map((f) => f.id));
    expect(BUILT_IN.claims.filter((s) => s.fib && s.bend)).toEqual([]);
    expect(bends.length).toBeGreaterThanOrEqual(80);
    for (const s of BUILT_IN.claims) if (s.bend?.punch) expect(s.bend.punch, s.id).not.toBe(s.punch);
    for (const f of fibsOf(BUILT_IN)) expect(bends.find((b) => b.id === f.id)!.say, f.id).toBe(mended(f.parts));
  });
  it("each have three bits to bend, one of which gets by, and something for Oo to say to each", () => {
    for (const b of bends) {
      expect(bits(b), b.id).toHaveLength(3);
      expect(bits(b).filter((p) => p.slip), b.id).toHaveLength(1);
      expect(Object.keys(SLIPS), b.id).toContain(b.parts[slipOf(b.parts)]!.slip);
      for (const p of bits(b)) {
        expect(p.fib!.toLowerCase(), b.id).not.toBe(p.text.toLowerCase());
        expect(p.fib!.length, `${b.id}: ${p.fib}`).toBeLessThanOrEqual(18);
        expect(p.oo!.length, `${b.id}: ${p.oo}`).toBeLessThanOrEqual(36);
        expect(p.oo, b.id).toMatch(/^[A-Z0-9“].*[.!?]”?$/);
        expect(p.oo, b.id).not.toMatch(/ {2}|["']|—|–|\|/);
      }
      // Bent anywhere, it still reads like a sentence.
      const vowel = (w: string) => /^[aeio]/i.test(w.replace(/^[^a-z0-9]+/i, ""));
      b.parts.forEach((p, i) => {
        const before = b.parts[i - 1]?.text ?? "";
        if (p.bit && /\ban? $/i.test(before)) expect(vowel(p.fib!), `${b.id}: ${before}${p.fib}`).toBe(/\ban $/i.test(before));
        const said = bent(bentAt(b.parts, p.bit ? i : null));
        expect(said, b.id).toMatch(/^[A-Z0-9“].*[.!?”]$/);
        expect(said, b.id).not.toMatch(/ {2}|["']| [.,]|—|–/);
      });
    }
  });
  it("have a plainer lie behind each of their two jokes, for telling to a person: as short, dressed like what's so, and like none of the others", () => {
    const bare = (x: string) => x.toLowerCase().replace(/[“”.]/g, "").replace(/^(a|an|the) /, "");
    for (const b of bends) {
      for (const p of bits(b)) {
        expect(p.plain !== undefined, `${b.id}: ${p.text}`).toBe(!p.slip);
        if (p.plain === undefined) continue;
        expect(p.plain.length, `${b.id}: ${p.plain}`).toBeLessThanOrEqual(18);
        expect(p.plain, b.id).not.toMatch(/ {2}|["']|—|–|\|/);
        expect(/[.?!]”?$/.test(p.plain), `${b.id}: ${p.plain}`).toBe(/[.?!]”?$/.test(p.text));
        const said = bent(asTold(b.parts, { bit: b.parts.indexOf(p), text: p.plain }));
        expect(said, b.id).toMatch(/^[A-Z0-9“].*[.!?”]$/);
        expect(said, b.id).not.toMatch(/ [.,]|\.\.|a a/);
      }
      const all = bits(b).flatMap((p) => [p.text, p.fib!, ...(p.plain ? [p.plain] : [])]).map(bare);
      expect(new Set(all).size, b.id).toBe(8);
    }
  });
  it("have the one that gets by first, second and third, not the same way each time (the odd part does like to come last)", () => {
    const places = bends.map((b) => bits(b).findIndex((p) => p.slip));
    for (const place of [0, 1, 2]) expect(places.filter((x) => x === place).length / places.length, `place ${place + 1}`).toBeGreaterThan(0.15);
  });
  it("never have Oo say the same thing to two of them", () => {
    const said = bends.flatMap((b) => bits(b).map((p) => p.oo));
    expect(said.filter((x, i) => said.indexOf(x) !== i)).toEqual([]);
  });
  it("say why it got by, in a line or two", () => {
    for (const slip of Object.keys(SLIPS) as (keyof typeof SLIPS)[]) {
      expect(SLIPS[slip].nobody.length).toBeLessThanOrEqual(30);
      expect(howItWorks(slip).length).toBeLessThanOrEqual(130);
    }
    for (const said of [...LINES.sold, ...LINES.resold, ...LINES.busted]) expect(said.length, said).toBeLessThanOrEqual(13);
    for (const said of [...LINES.duped, ...LINES.smug]) expect(said.length, said).toBeLessThanOrEqual(28);
  });
});

describe("where it flies", () => {
  const days = Array.from({ length: 42 }, (_, i) => i).reduce<string[]>((a) => [...a, a.length ? dayAfter(a.at(-1)!) : FIRST_DAY], []);
  const flights = days.map((d) => ({ d, f: dailyFlight(BUILT_IN, d) }));
  it("only on Lie-day, once, in Fix the Fib's place, with the day's word for it", () => {
    for (const { d, f } of flights) {
      const venus = planetOf(d).id === "venus";
      expect(f.filter((s) => s.kind === "bend").length, d).toBe(venus ? 1 : 0);
      if (venus) expect(f.some((s) => s.kind === "fib"), d).toBe(false);
    }
    expect(ruleAt("venus", 1, [{ kind: "trio" }, whales])).toBe("Oo’s lied all day. Payback time.");
  });
  it("from your third flight on: until then it's the Troo or Lie it also is", () => {
    expect(BEND_FROM).toBe(2);
    expect(FIB_FROM).toBe(BEND_FROM);
    for (const { d, f } of flights) {
      const i = f.findIndex((s) => s.kind === "bend");
      if (i < 0) continue;
      const own = f[i] as Bend;
      expect(known(f, BEND_FROM)[i], d).toBe(own);
      expect(known(f, BEND_FROM - 1)[i], d).toBe(own.of);
      expect(gently(known(f, 0)).some((s) => s.kind === "bend"), d).toBe(false);
    }
  });
  it("on a free flight there too, to any topic", () => {
    let there = 0;
    for (let seed = 1; seed < 30; seed++) {
      const how = { met: {}, month: 1, rand: seeded(seed), planet: "venus" as const };
      const stops = freeFlight(BUILT_IN, how);
      expect(stops.filter((s) => s.kind === "fib")).toEqual([]);
      there += stops.filter((s) => s.kind === "bend").length;
      expect(freeFlight(BUILT_IN, { ...how, rand: seeded(seed), planet: "mars" }).some((s) => s.kind === "bend")).toBe(false);
    }
    expect(there).toBeGreaterThan(20);
    for (const topic of TOPIC_IDS) {
      const how = { met: {}, month: 1, rand: seeded(3), planet: "venus" as const };
      const stops = steered(freeFlight(BUILT_IN, how), BUILT_IN, topic, how);
      expect(new Set(stops.map((s) => s.id)).size, topic).toBe(stops.length);
    }
  });
});

describe("sharing one", () => {
  it("goes to a friend as the Fix the Fib it also is: nothing they'd have to tell Oo", () => {
    for (const b of bends) {
      expect(askText(b), b.id).toBe(askText(asFib(b.of) ?? b.of));
      expect(answerText(b), b.id).toBe(answerText(asFib(b.of) ?? b.of));
      // Once Oo has bought it, it goes with your own lie in it.
      const yours = asYours(b, slipOf(b.parts));
      const { fib, text } = b.parts[slipOf(b.parts)]!;
      expect(askText(yours), b.id).toBe(`🤥 I changed one bit of a true story. Which one?\n${quoted(bent(bentAt(b.parts, slipOf(b.parts))))}\n\nTake a guess. No looking it up!`);
      const bare = (x: string) => x.replace(/[“”]/g, "").replace(/\.$/, "");
      expect(askText(yours), b.id).toContain(bare(fib!));
      expect(answerText(yours), b.id).toContain(`The lie was ${quoted(/[.”]$/.test(fib!) ? fib! : `${fib}.`)} It’s really`);
      expect(answerText(yours), b.id).toContain(bare(text));
    }
  });
  it("never as one that fooled you", () => {
    const run = { stops: [whales], marks: [{ id: whales.id, kind: "bend" as const, ok: false, points: 0, off: 2 }] };
    expect(dareOf(run)).toEqual({ story: whales, got: false });
  });
});
