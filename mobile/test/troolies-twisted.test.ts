import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { asBend, echoed, hasBend } from "../src/lib/troolies/bend";
import { TWISTED_FOR, planetOf, stopsOf } from "../src/lib/troolies/days";
import { BUILT_IN, flipped, idOf, storyOf, tellingOf, toldAgain, toldAs } from "../src/lib/troolies/deck";
import { asPost } from "../src/lib/troolies/fishy";
import { TILE, asFib, bent } from "../src/lib/troolies/fib";
import { AHEAD, FIRST_DAY, TALE_APART, TWISTED_FROM, comingUp, dailyFlight, dayAfter, daysBetween, firstFlight, fliesOn, freeFlight, gently, isNew, isRematch, known, monthOf, numberTold, payback, punched, rushClaims, steered, withRematch, type Met } from "../src/lib/troolies/flight";
import { SCORE, afterAnswer, almost, answer, canAsk, canStar, lockIn, startRun, trickOf, twistedPoints } from "../src/lib/troolies/game";
import { layoutFor, lineSize, lineWidth } from "../src/lib/troolies/layout";
import { LINES } from "../src/lib/troolies/lines";
import { isTrue } from "../src/lib/troolies/pass";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen, type Progress } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import { TRIES, TWISTS, WHEELS, asTwisted, countText, endText, heldOut, heldText, isTwisted, keptAs, leftText, lineOf, lockSize, lockSpots, nearly, reads, rightIn, shownOn, standing, tryText, triedSize, triedText, tryFrom, turnedBy, twistFrom, underOf, windows, type Try } from "../src/lib/troolies/twisted";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Story, Twisted } from "../src/lib/troolies/types";

const claims = BUILT_IN.claims.filter(hasBend);
const claim = (id: string) => BUILT_IN.claims.find((s) => s.id === id)!;
const told = (id: string, twist = 0) => asTwisted(claim(id), twist)!;
const find = (id: string) => storyOf(BUILT_IN, id);
const isTurned = (s: Story): s is Twisted => s.kind === "twisted";
const all = claims.map((s) => asTwisted(s, 5)!);
const every = Array.from({ length: TWISTS }, (_, i) => i);
const phones = [
  { w: 320, h: 568, top: 20, bottom: 0 }, { w: 375, h: 667, top: 20, bottom: 0 }, { w: 375, h: 812, top: 50, bottom: 34 }, { w: 393, h: 852, top: 59, bottom: 34 },
  { w: 430, h: 932, top: 59, bottom: 34 }, { w: 744, h: 1133, top: 24, bottom: 20 }, { w: 1032, h: 1376, top: 24, bottom: 20 },
];

describe("a twisted story", () => {
  it("has three wheels: what it came with, and two more things, one of which is so", () => {
    expect(claims.length).toBeGreaterThanOrEqual(88);
    for (const s of claims) {
      const bend = asBend(s)!;
      for (const twist of every) {
        const back = asTwisted(s, twist)!;
        expect(back, s.id).toMatchObject({ kind: "twisted", id: s.id, twist, story: s.story, source: s.source, topic: s.topic, level: s.level });
        expect(back.of).toBe(s);
        expect(back.wheels).toHaveLength(WHEELS);
        // What's so comes up first on the ones the twist says.
        expect(back.wheels.map((w) => w.so)).toEqual([0, 1, 2].map((i) => (twist & (1 << i) ? 0 : 1)));
        for (const w of back.wheels) {
          const three = [w.wrong, ...w.on].map((x) => x.toLowerCase());
          expect(new Set(three).size, three.join(" / ")).toBe(3);
          expect(w.on[w.so]).toBe(bend.parts[w.bit]!.text);
          expect(w.wrong).toBe(bend.parts[w.bit]!.fib);
        }
        // One of them is the dull one, which is the one that holds out.
        expect(back.wheels.filter((w) => w.slip)).toHaveLength(1);
        // Twisted, every bit of it is wrong; turned right, it's the true sentence.
        expect(reads(back.parts, back.wheels, [null, null, null])).not.toContain(back.say);
        expect(reads(back.parts, back.wheels, back.wheels.map((w) => w.so))).toBe(back.say);
        expect(bent(back.parts)).toBe(back.say);
      }
    }
    // A Troo or Lie without a sentence for it can't be one.
    expect(asTwisted(BUILT_IN.claims.find((s) => !hasBend(s))!, 0)).toBeNull();
    expect(every.every(isTwisted)).toBe(true);
    expect([TWISTS, -1, 0.5, NaN].some(isTwisted)).toBe(false);
  });

  it("leaves a lie on the dull wheel, too, that's no other name for what's so, and no wider than the rest", () => {
    for (const s of claims) {
      const back = asTwisted(s, 0)!;
      const { parts } = asBend(s)!;
      for (const w of back.wheels) {
        const lie = w.on[w.so ? 0 : 1];
        expect(lie.length, lie).toBeLessThanOrEqual(18);
        expect(lie, s.id).not.toMatch(/['"]|—|\bviral|\bscoop|\|/i);
        expect(isTrue(parts, w.bit, lie), `${s.id}: ${lie}`).toBe(false);
        expect(isTrue(parts, w.bit, w.wrong), `${s.id}: ${w.wrong}`).toBe(false);
        expect(isTrue(parts, w.bit, w.on[w.so]), `${s.id}: ${w.on[w.so]}`).toBe(true);
        // It's as much the end of its sentence as what's so is, and as much an amount.
        const ends = (x: string) => `${/^\$/.test(x)} ${/[.!?]”?$/.test(x)}`;
        expect(ends(lie), `${s.id}: ${lie} for ${w.on[w.so]}`).toBe(ends(w.on[w.so]));
        // (For a number, another number.)
        if (/\d/.test(w.on[w.so])) expect(lie, `${s.id}: for ${w.on[w.so]}`).toMatch(/\d/);
      }
    }
  });

  it("has Oo say something to a wrong one that gives none of the three away", () => {
    const words = (text: string) => new Set((text.toLowerCase().replace(/’/g, "").match(/[a-z0-9]+/g) ?? []).map((w) => (w.length > 4 ? w.replace(/(ing|ers|er|es|ed|s)$/, "") : w)));
    const little = words("the a an of to in on for it its his her he she they them was were is are and or with at by as from that this not no so i my me your you had has have be been did do does who what how one two then than there too out up");
    const usual = new Set(claims.flatMap((s) => asBend(s)!.parts.flatMap((p) => (p.oo ? [p.oo] : []))));
    const instead = claims.flatMap((s) => asBend(s)!.parts.flatMap((p) => (p.mum ? [p.mum] : [])));
    expect(instead.length).toBeGreaterThan(60);
    // Each of them only once, and none that you've heard on Lie-day.
    expect(new Set(instead).size).toBe(instead.length);
    expect(instead.filter((x) => usual.has(x))).toEqual([]);
    for (const line of instead) {
      expect(line.length, line).toBeLessThanOrEqual(36);
      expect(line).toMatch(/^[A-Z0-9“].*[.!?]”?$/);
      expect(line).not.toMatch(/['"]|—| {2}|\bviral|\bscoop/i);
    }
    for (const s of claims) {
      const back = asTwisted(s, 0)!;
      const { parts } = asBend(s)!;
      // What everybody sees from the start: the words between the wheels, and what's on them when it comes back.
      const seen = words(`${parts.map((p) => (p.bit ? "" : p.text)).join(" ")} ${back.wheels.map((w) => w.wrong).join(" ")}`);
      for (const w of back.wheels) {
        expect(w.oo).toBe(parts[w.bit]!.mum ?? parts[w.bit]!.oo);
        const says = words(w.oo);
        for (const other of back.wheels) {
          const [one, two] = other.on.map(words) as [Set<string>, Set<string>];
          const telling = [...one, ...two].filter((x) => one.has(x) !== two.has(x) && !little.has(x) && !seen.has(x));
          expect(telling.filter((x) => says.has(x)), `${s.id}: “${w.oo}”`).toEqual([]);
        }
      }
    }
  });

  it("has a punch line you haven't heard yet, that fits", () => {
    const had = new Set(BUILT_IN.claims.flatMap((s) => [s.punch, s.flip?.punch, s.fib?.punch, s.bend?.punch]));
    const others = new Set([...BUILT_IN.trios, ...BUILT_IN.warps, ...BUILT_IN.guesses, ...BUILT_IN.eggs].map((s) => s.punch).concat(BUILT_IN.trios.flatMap((s) => s.says.map((x) => x.quip!)), BUILT_IN.bosses.flatMap((s) => [s.punch, s.again?.punch ?? "", s.tale?.punch ?? ""])));
    const all = [...BUILT_IN.claims, ...BUILT_IN.warps, ...BUILT_IN.guesses, ...BUILT_IN.eggs];
    const lines = all.map((s) => s.back!);
    for (const s of all) {
      expect(s.back, s.id).toBeDefined();
      // (Its own the first time you're told it, any way at all, and this one the time after that.)
      for (const t of s.kind === "claim" ? [s, flipped(s), asBend(s), asTwisted(s, 0), asFib(s), asPost(s)] : [s]) {
        if (!t) continue;
        expect(t.punch, s.id).not.toBe(s.back);
        expect(toldAgain<Story>(t), s.id).toEqual({ ...t, punch: s.back });
      }
      expect(s.back!.length, s.back).toBeLessThanOrEqual(48);
      expect(s.back, s.id).not.toMatch(/['"]|—| {2}|\bviral|\bscoop/i);
      expect(s.back, s.id).toMatch(/[.?!][”)]?$/);
    }
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) expect(had.has(line) || others.has(line), line).toBe(false);
  });

  it("isn't new again because it's long since you were asked about it: it has come back since", () => {
    const m = { n: 1, ok: 1, last: "2027-01-03" };
    const s = claim("salmon-hats");
    expect(isNew(s, { [s.id]: m }, "2027-08-10")).toBe(true);
    expect(isNew(s, { [s.id]: { ...m, twisted: "2027-08-03" } }, "2027-08-10")).toBe(false);
    expect(isNew(s, { [s.id]: { ...m, tale: "2027-08-03" } }, "2027-08-10")).toBe(false);
    expect(isNew(s, { [s.id]: { ...m, twisted: "2027-08-03" } }, "2028-03-10")).toBe(true);
  });

  it("isn't told twice in a row with the same punch line, whichever way it comes back", () => {
    // The ways one can come back, each some weeks after the last.
    // (A true one can be a Twisted, a lie a post; no story is both.)
    for (const s of [claim("salmon-hats"), BUILT_IN.claims.find((c) => asPost(c))!]) {
      const other = asTwisted(s, 3) ?? asPost(s)!;
      const ways: Story[] = [s, other, s, other, flipped(s), other, other, s];
      let p: Progress = EMPTY;
      let last: string | null = null;
      ways.forEach((as, i) => {
        const day = `2027-${String(2 + i).padStart(2, "0")}-10`;
        const told = punched(as, p.met, day);
        expect(told.punch, `${s.id} ${i}`).not.toBe(last);
        // Once more on its own day (looked at again, or on the landing) it's the one it was.
        p = afterStop(p, told, i % 2 === 0, day);
        expect(punched(as, p.met, day).punch, `${s.id} ${i} again`).toBe(told.punch);
        last = told.punch;
      });
    }
  });

  it("isn't told twice in a row with the same punch line", () => {
    const s = claim("salmon-hats");
    const at = (n: number, last: string) => punched(asTwisted(s, 3)!, { "salmon-hats": { n, ok: n, last } }, "2027-01-20").punch;
    const own = asTwisted(s, 3)!.punch;
    expect(punched(asTwisted(s, 3)!, {}, "2027-01-20").punch).toBe(own);
    expect([1, 2, 3].map((n) => at(n, "2027-01-02"))).toEqual([s.back, own, s.back]);
    // Once it has been answered it's still told as it was.
    expect([1, 2, 3].map((n) => at(n, "2027-01-20"))).toEqual([own, s.back, own]);
    for (const x of BUILT_IN.bosses) expect(toldAgain(x)).toBe(x);
  });

  it("goes by a name of its own, with how its wheels stood", () => {
    for (const twist of every) {
      const back = told("salmon-hats", twist);
      expect(tellingOf(back)).toBe(`salmon-hats%${twist}`);
      expect(idOf(tellingOf(back))).toBe("salmon-hats");
      expect(toldAs(tellingOf(back), find)).toEqual(back);
    }
    // One that can't be is the story itself.
    expect(toldAs("salmon-hats%9", find)).toMatchObject({ kind: "claim" });
    expect(toldAs("chess-robot%1", find)).toMatchObject({ kind: "boss" });
  });
});

describe("turning its wheels", () => {
  it("does away with what it came with for good, and then goes round between the other two", () => {
    expect([0, 1, 2, 3, 4, 5].map(turnedBy)).toEqual([null, 0, 1, 0, 1, 0]);
    const [w] = told("salmon-hats", 1).wheels;
    expect([0, 1, 2, 3].map((n) => shownOn(w!, turnedBy(n)))).toEqual(["sea lions", "killer whales", "gray whales", "killer whales"]);
  });

  it("is kept as a number from 1, and read back as it was", () => {
    const tries = every.map((n) => tryFrom(n + 1));
    expect(new Set(tries.map(String)).size).toBe(TWISTS);
    for (const [n, at] of tries.entries()) expect(keptAs(at)).toBe(n + 1);
  });

  it("says how many are right, and is over with all three, or after the third try", () => {
    const { wheels } = told("salmon-hats", 6);
    const right = wheels.map((w) => w.so) as Try;
    const off = (...which: number[]) => keptAs(right.map((a, i) => (which.includes(i) ? 1 - a : a)) as unknown as Try);
    expect(TRIES).toBe(3);
    expect(standing(wheels, [])).toEqual({ tries: [], over: false, ok: false });
    expect(standing(wheels, [off(0, 1, 2)])).toMatchObject({ tries: [{ right: 0 }], over: false, ok: false });
    expect(standing(wheels, [off(0, 1, 2), off(1)])).toMatchObject({ tries: [{ right: 0 }, { right: 2 }], over: false });
    expect(standing(wheels, [off(1), off()])).toMatchObject({ tries: [{ right: 2 }, { right: 3 }], over: true, ok: true });
    expect(standing(wheels, [off(1), off(0), off(2)])).toMatchObject({ over: true, ok: false });
    // Whatever else is kept, by some mistake, isn't a try.
    expect(standing(wheels, [off(1), off(0), off(2), off()])).toMatchObject({ over: true, ok: false });
    expect([0, 1, 2, 3].map(countText)).toEqual(["0 OF 3", "1 OF 3", "2 OF 3", "3 OF 3"]);
    expect([[null, null, null], [0, null, null], [0, null, 1]].map((at) => leftText(at as (0 | 1 | null)[]))).toEqual(["3 TO TURN", "2 TO TURN", "1 TO TURN"]);
    for (const n of every) expect(rightIn(wheels, tryFrom(n + 1))).toBe(right.filter((a, i) => a === tryFrom(n + 1)[i]).length);
  });

  it("can always be told apart from what's left: two tries narrow it to one or two", () => {
    // However it goes, a second try that could have been right leaves two at the most.
    for (const right of every)
      for (const first of every) {
        const same = (a: number, b: number) => tryFrom(a + 1).filter((x, i) => x === tryFrom(b + 1)[i]).length;
        const left = every.filter((n) => same(n, first) === same(right, first));
        if (left.length === 1) continue;
        for (const second of left) if (second !== right) expect(left.filter((n) => n !== second && same(n, second) === same(right, second)).length).toBeLessThanOrEqual(2);
      }
  });

  it("says so when it was the dull bit that held out, and only then", () => {
    const { wheels } = told("salmon-hats", 0);
    const dull = wheels.findIndex((w) => w.slip);
    const right = wheels.map((w) => w.so) as Try;
    const but = (...which: number[]) => right.map((a, i) => (which.includes(i) ? 1 - a : a)) as unknown as Try;
    const tries = (...at: Try[]) => ({ tries: at.map((t) => ({ at: t, right: rightIn(wheels, t) })) });
    expect(heldOut(wheels, tries(right))).toBeNull();
    expect(heldOut(wheels, tries(but(dull), right))).toBe("map");
    expect(heldOut(wheels, tries(but(0, 1, 2), but(dull), right))).toBe("map");
    expect(heldOut(wheels, tries(but(dull), but(dull), but(dull)))).toBe("map");
    // It was an odd one last, or more than one.
    expect(heldOut(wheels, tries(but((dull + 1) % 3), right))).toBeNull();
    expect(heldOut(wheels, tries(but(dull), but(0, 1, 2), right))).toBeNull();
    for (const s of claims) for (const w of asTwisted(s, 0)!.wheels) if (w.slip) expect(heldText(w.slip).length, heldText(w.slip)).toBeLessThanOrEqual(33);
  });
});

describe("a lock that had all of it right but one", () => {
  const { wheels } = asTwisted(claim("salmon-hats"), 3)!;
  const right = wheels.map((w) => w.so) as Try;
  const but = (...which: number[]) => keptAs(right.map((a, i) => (which.includes(i) ? 1 - a : a)) as unknown as Try);

  it("is a near miss, whichever of its tries that was, and only once there are no more of them", () => {
    expect(nearly(wheels, [but(0), but(0, 1), but(0, 2)])).toBe(true);
    expect(nearly(wheels, [but(0, 1, 2), but(0, 1), but(2)])).toBe(true);
    // Never more than one of them; there's a try left; or it opened.
    expect(nearly(wheels, [but(0, 1, 2), but(0, 1), but(1, 2)])).toBe(false);
    expect(nearly(wheels, [but(0), but(0, 1)])).toBe(false);
    expect(nearly(wheels, [but(0), but(0, 1), but()])).toBe(false);
    expect(nearly(wheels, [])).toBe(false);
  });

  it("keeps its light, and nothing else", () => {
    const run = startRun("daily", "2027-01-19", [asTwisted(claim("salmon-hats"), 3)!], "mars", [], 1);
    const lost = (...kept: number[]) => {
      const tried = kept.reduce(lockIn, run);
      return answer(tried, false, 0, almost(tried, TRIES));
    };
    const near = lost(but(0), but(0, 1), but(0, 2));
    expect([near.lost, near.points, near.run.streak, near.run.lit]).toEqual([null, 0, 0, [true, true, true]]);
    expect(near.held).not.toBeNull();
    const far = lost(but(0, 1, 2), but(0, 1), but(1, 2));
    expect([far.held, far.run.lit.filter(Boolean).length]).toEqual([null, 2]);
  });
});

describe("the lock on the screen", () => {
  it("has the other thing on a wheel under it, clear of the next line's wheel and of its neighbor's, on every iPhone", () => {
    for (const phone of phones) {
      const l = layoutFor(phone);
      const spots = lockSpots(l);
      for (const s of claims.map((c) => asTwisted(c, 5)!)) {
        const { size, rows } = lockSize(windows(s.parts, s.wheels), spots, l.small);
        const { letters, h: high, top } = underOf(size);
        expect(letters, s.id).toBeGreaterThanOrEqual(11.5);
        // From the top of a line to the top of its wheels.
        const above = ((TILE.lead - TILE.tall) / 2) * size;
        rows.forEach((row, i) => {
          const { h, under } = lineOf(row, size);
          const has = row.flat().some((b) => b.bit !== undefined);
          expect(under > 0, s.id).toBe(has);
          if (has) expect(h + (i < rows.length - 1 ? above : spots.pad) - (above + top + high), `${s.id} at ${phone.w}`).toBeGreaterThanOrEqual(3);
        });
        for (const w of s.wheels) {
          const wide = (windows(s.parts, s.wheels)[w.bit]!.em! + 2 * TILE.pad) * size;
          for (const x of w.on) expect(lineWidth(`or ${x}`) * letters, `${s.id}: ${x} at ${phone.w}`).toBeLessThanOrEqual(wide + 6);
        }
      }
    }
  });

  it("has room for every sentence on every iPhone, with whatever is on its wheels, and no wheel in two", () => {
    for (const phone of phones) {
      const l = layoutFor(phone);
      const spots = lockSpots(l);
      for (const s of all) {
        const { size, rows, h } = lockSize(windows(s.parts, s.wheels), spots, l.small);
        expect(h, `${s.id} at ${phone.w}`).toBeLessThanOrEqual(spots.room);
        expect(size, `${s.id} at ${phone.w}`).toBeGreaterThanOrEqual(phone.w === 320 ? 15 : 17);
        expect(rows.flat(2).some((b) => b.split), `${s.id} at ${phone.w}`).toBe(false);
        // A wheel is as wide as the widest thing on it, whatever it shows.
        for (const w of s.wheels) for (const x of [w.wrong, ...w.on]) expect(windows(s.parts, s.wheels)[w.bit]!.em!).toBeGreaterThan(lineWidth(x));
        // High enough for a thumb, with what's over and under it.
        expect(size * TILE.tall + 8, `${s.id} at ${phone.w}`).toBeGreaterThan(30);
      }
      // The tries are under it, over the button.
      expect(spots.top + spots.room + spots.gap + TRIES * spots.row).toBeLessThan(l.next.y);
    }
  });

  it("is laid out the same however the wheels stand, so nothing moves, and nothing's given away", () => {
    const l = layoutFor(phones[3]!);
    const spots = lockSpots(l);
    for (const s of claims) {
      const [a, b] = [asTwisted(s, 0)!, asTwisted(s, 7)!].map((x) => lockSize(windows(x.parts, x.wheels), spots, l.small));
      expect(a).toEqual(b);
    }
  });

  it("has a line for each try that tells it from the others, and can be read", () => {
    const l = layoutFor(phones[0]!);
    for (const s of all) {
      const lines = every.map((n) => triedText(s.wheels, tryFrom(n + 1)));
      expect(new Set(lines).size, s.id).toBe(TWISTS);
      for (const line of lines) {
        expect(line.split(" · ")).toHaveLength(WHEELS);
        const size = triedSize(line, l.cw - 28 - 40);
        expect(size, line).toBeGreaterThanOrEqual(9);
        expect(lineWidth(line) * size, line).toBeLessThanOrEqual(l.cw - 28 - 40 + 1);
      }
    }
  });

  it("has something to say each time that fits", () => {
    for (const s of [...LINES.untwisted, ...LINES.jammed]) expect(s.length, s).toBeLessThanOrEqual(13);
    expect([1, 2, 3].map(tryText)).toEqual(["First try.", "On the second try.", "On the third try."]);
    expect([0, 1, 2].map(endText)).toEqual(["None right, in the end.", "1 of 3 right, in the end.", "2 of 3 right, in the end."]);
    for (const s of [...LINES.untwistedOo, ...LINES.jammedOo]) expect(s.length, s).toBeLessThanOrEqual(28);
    // Over the lock, on the narrowest iPhone.
    for (const s of LINES.unheard) expect(lineSize(s, 292, 14.5, 11), s).toBeGreaterThanOrEqual(14);
    for (const s of LINES.since) expect(lineSize(s.replace("{day}", "Dec 28"), 292, 14.5, 11), s).toBeGreaterThanOrEqual(13);
    for (const s of LINES.since) expect(s).toContain("{day}");
    for (const s of LINES.unsworn) expect(lineSize(s, 292, 14.5, 11), s).toBeGreaterThanOrEqual(13);
    for (const s of all) for (const w of s.wheels) expect(echoed(w.wrong, Boolean(w.slip)).length).toBeLessThanOrEqual(19);
  });
});

describe("when there is one", () => {
  /** Somebody who flies every day's flight, as the game keeps it. `ok`: how they do on a story they haven't met. */
  const flying = (ok: (n: number, id: string) => boolean) => {
    let p: Progress = EMPTY;
    const out: { day: string; flight: Story[]; before: Record<string, Met> }[] = [];
    for (let n = 0, day = FIRST_DAY; n < 330; n++, day = dayAfter(day)) {
      const dealt = n ? dailyFlight(BUILT_IN, day, null, p.met) : gently(firstFlight(BUILT_IN));
      const flight = withRematch(known(dealt, n), BUILT_IN, { met: p.met, day, flights: n });
      out.push({ day, flight, before: p.met });
      for (const s of flight) p = afterStop(p, s, ok(n, s.id), day);
    }
    return out;
  };
  const flown = flying(() => true);
  const turned = flown.flatMap(({ day, flight, before }, n) => flight.filter(isTurned).map((twisted) => ({ n, day, twisted, flight, before })));
  /** The ones of a story they hadn't met. */
  const unheard = turned.filter(({ twisted, before }) => !before[twisted.id]);

  it("is from somebody's second week on, on the three days a week that have no tale and no lie of yours", () => {
    expect(TWISTED_FROM).toBe(10);
    expect(turned[0]!.n).toBeGreaterThanOrEqual(TWISTED_FROM);
    expect(turned[0]!.n).toBeLessThan(TWISTED_FROM + 3);
    for (const { day, flight, twisted } of turned) {
      const planet = planetOf(day).id;
      expect(TWISTED_FOR[planet], day).toBeDefined();
      expect([stopsOf(planet, "twisted"), stopsOf(planet, "tale"), stopsOf(planet, "bend")]).toEqual([1, 0, 0]);
      expect(flight.filter(isTurned)).toHaveLength(1);
      expect(twisted.instead!.kind).toBe(TWISTED_FOR[planet]);
      expect(twisted.instead!.months ?? twisted.instead!.fresh).toBeUndefined();
      expect(new Set(flight.map((s) => s.id)).size).toBe(flight.length);
      expect(flight.at(-1)!.kind).toBe("boss");
    }
    // Every one of those days has one, all year long.
    const days = flown.filter(({ day }, n) => n >= TWISTED_FROM && TWISTED_FOR[planetOf(day).id]);
    expect(turned.length / days.length).toBeGreaterThan(0.95);
    for (const planet of ["moon", "mercury", "venus", "saturn", "open"] as const) expect(stopsOf(planet === "open" ? null : planet, "twisted")).toBe(0);
  });

  it("is what it stands in for to somebody who's newer than that", () => {
    const { flight, twisted } = turned[0]!;
    const newer = known(flight, TWISTED_FROM - 1);
    expect(newer.some(isTurned)).toBe(false);
    expect(newer).toHaveLength(flight.length);
    expect(newer[flight.indexOf(twisted)]).toBe(twisted.instead);
    for (const { flight: early } of flown.slice(0, TWISTED_FROM)) expect(early.some(isTurned)).toBe(false);
  });

  it("is of a story you haven't heard, as long as there are any: that of the Fix the Fib whose seat it has, if it has one's", () => {
    expect(unheard.length).toBeGreaterThan(16);
    expect(turned.slice(0, 12)).toEqual(unheard.slice(0, 12));
    // (An old one only when every one that's left is on the next flights anyway.)
    for (const { n, before, flight, twisted } of turned) {
      const left = claims.filter((s) => !before[s.id] && !s.months && (twisted.instead!.kind === "fib") === Boolean(s.fib) && !flight.some((x) => x.id === s.id)).map((s) => s.id);
      const next = new Set(flown.slice(n + 1, n + 1 + 2 * TALE_APART).flatMap((f) => f.flight.map((s) => s.id)));
      if (before[twisted.id]) expect(left.filter((id) => !next.has(id)), flown[n]!.day).toEqual([]);
    }
    for (const { twisted, day, flight } of unheard) {
      if (twisted.instead!.kind === "fib") expect(twisted.id, day).toBe(twisted.instead!.id);
      else expect(claim(twisted.id).fib, day).toBeUndefined();
      // Nothing else on the flight is about it, or gives it away.
      const others = flight.filter((s) => s !== twisted).flatMap(numberTold);
      expect(others, day).not.toContain(twisted.id);
    }
  });

  it("isn't about to come around some other way, nor was it just told", () => {
    for (const { n, day, twisted, before } of turned) {
      if (before[twisted.id]) expect(daysBetween(before[twisted.id]!.last, day), `${twisted.id} on ${day}`).toBeGreaterThanOrEqual(TALE_APART);
      for (const later of flown.slice(n + 1, n + TALE_APART)) expect(later.flight.map((s) => s.id), `after ${day}`).not.toContain(twisted.id);
    }
    // It isn't asked again in the days after, not even by somebody it had fooled.
    const fooled = flying((n, id) => (n + id.length) % 3 > 0);
    for (const [n, { day, flight }] of fooled.entries())
      for (const twisted of flight.filter(isTurned)) for (const later of fooled.slice(n + 1, n + TALE_APART)) expect(later.flight.map((s) => s.id), `after ${day}`).not.toContain(twisted.id);
    expect(fooled.filter(({ flight }) => flight.some(isTurned)).length).toBeGreaterThan(110);
    // One that wouldn't open has a rematch, though, some weeks on.
    const back = fooled.flatMap(({ day, flight, before }) => flight.filter((s) => before[s.id]?.twisted && isRematch(before[s.id], day) && !isTurned(s)));
    expect(back.length).toBeGreaterThan(3);
  });

  it("never opens on a tap on each, nor has none of them right then, but is every other way", () => {
    const twists = turned.map(({ twisted }) => twisted.twist);
    expect(new Set(twists)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    expect([0, 0.17, 0.34, 0.51, 0.67, 0.84, 0.999].map(twistFrom)).toEqual([1, 2, 3, 4, 5, 6, 6]);
    for (const { twisted } of turned) expect([1, 2]).toContain(rightIn(twisted.wheels, [0, 0, 0]));
    for (const i of [0, 1, 2]) {
      const first = turned.filter(({ twisted }) => twisted.wheels[i]!.so === 0).length / turned.length;
      expect(first).toBeGreaterThan(0.35);
      expect(first).toBeLessThan(0.65);
    }
    // The same day's flight is twisted the same way, however often it's dealt.
    const { day, before, twisted } = turned[5]!;
    expect(dailyFlight(BUILT_IN, day, null, before).find(isTurned)).toEqual(twisted);
  });

  it("goes back to those you've met when there are none left, the one from longest ago first, and to each before any a second time", () => {
    const ids = turned.map(({ twisted }) => twisted.id);
    expect(new Set(ids.slice(0, 80)).size).toBe(80);
    const first = turned.find(({ twisted, before }) => before[twisted.id]);
    expect(first!.before[first!.twisted.id]!.twisted).toBeUndefined();
    expect(daysBetween(first!.before[first!.twisted.id]!.last, first!.day)).toBeGreaterThan(30);
  });

  it("isn't in a Rush, nor on a free flight or a Payback, which keep off its story for a week", () => {
    const { n, day, twisted } = turned[8]!;
    const met = { ...flown[n + 1]!.before, [twisted.id]: { ...flown[n + 1]!.before[twisted.id]!, ok: 0 } };
    const after = dayAfter(day);
    const how = { met, month: monthOf(after), rand: seeded(3), today: after, soon: comingUp(BUILT_IN, after, met) };
    for (let i = 0; i < 40; i++) {
      const free = freeFlight(BUILT_IN, how);
      expect(free.some(isTurned)).toBe(false);
      expect(free.map((s) => s.id)).not.toContain(twisted.id);
      const toward = steered(free, BUILT_IN, TOPIC_IDS[i % TOPIC_IDS.length]!, how);
      expect(toward.some(isTurned)).toBe(false);
      expect(toward.map((s) => s.id)).not.toContain(twisted.id);
    }
    // Right after it, a Rush has it behind everything else you've met.
    const right = { ...how, met: flown[n + 1]!.before, today: day, day, soon: new Map<string, number>() };
    const rush = rushClaims(BUILT_IN, right).filter((s) => right.met[s.id]);
    const heard = (s: Story) => Math.max(...[right.met[s.id]!.last, right.met[s.id]!.twisted ?? ""].map((x) => (x ? Date.parse(x) : 0)));
    const at = rush.findIndex((s) => s.id === twisted.id);
    // (Give or take the few that are moved so there's no long run of one answer.)
    if (at >= 0) expect(rush.slice(0, at).filter((s) => heard(s) < Date.parse(day)).length).toBeGreaterThanOrEqual(rush.filter((s) => heard(s) < Date.parse(day)).length - 4);
    expect(rush.some(isTurned)).toBe(false);
    expect((payback(BUILT_IN, how) ?? []).map((s) => s.id)).not.toContain(twisted.id);
    expect(AHEAD).toBeGreaterThan(5);
  });

  it("has a Rush keep off its story for as long as a day's flight does", () => {
    const met: Progress["met"] = Object.fromEntries(claims.slice(0, 60).map((s, i) => [s.id, { n: 1, ok: 1, last: `2027-01-${String(1 + (i % 28)).padStart(2, "0")}` }]));
    // (The one you'd met the longest ago, so it would have come first.)
    met[claims[0]!.id] = { n: 1, ok: 1, last: "2026-12-24", twisted: "2027-02-20", jokes: { own: "2026-12-24", back: "2027-02-20" } };
    const rushOn = (day: string) => rushClaims(BUILT_IN, { met, month: monthOf(day), rand: seeded(4), soon: new Map(), today: day, day }).filter((s) => met[s.id]);
    const at = (day: string) => rushOn(day).findIndex((s) => s.id === claims[0]!.id);
    const all = rushOn("2027-02-28").length;
    expect(all).toBeGreaterThan(45);
    for (const day of ["2027-02-21", "2027-02-23", "2027-02-28"]) expect(at(day), day).toBeGreaterThan(all - 8);
    // Heard only last week, it isn't the one from longest ago after that, either; but it's in its place again.
    expect(at("2027-03-08")).toBeGreaterThan(4);
  });

  it("has a Rush tell what you've met with another punch line than the last time", () => {
    const met = Object.fromEntries(claims.slice(0, 40).map((s, i) => [s.id, { n: 1 + (i % 2), ok: 1, last: "2027-01-02" }]));
    const rush = rushClaims(BUILT_IN, { met, month: 1, rand: seeded(5), soon: new Map(), today: "2027-01-20", day: "2027-01-20" });
    const back = rush.filter((s) => met[s.id]);
    expect(back.length).toBeGreaterThan(20);
    for (const s of back) {
      const own = s.flipped && s.flip!.punch ? s.flip!.punch : claim(s.id).punch;
      expect(s.punch, s.id).toBe(met[s.id]!.n === 1 ? claim(s.id).back : own);
    }
  });

  it("is promised only where it's one or the other telling of the same story, and what's coming up counts what it stands in for", () => {
    const fib = unheard.filter(({ twisted }) => twisted.instead!.id === twisted.id)[2]!;
    const other = unheard.filter(({ twisted }) => twisted.instead!.id !== twisted.id)[2]!;
    const promised = ({ n, twisted }: (typeof turned)[number]) => fliesOn(BUILT_IN, twisted.id, flown[n - 1]!.day, flown[n - 1]!.before);
    expect(promised(fib)).toBe(fib.day);
    expect(promised(other)).not.toBe(other.day);
    const yesterday = flown[other.n - 1]!;
    const soon = comingUp(BUILT_IN, yesterday.day, yesterday.before);
    expect(soon.get(other.twisted.instead!.id) ?? 99).toBeLessThanOrEqual(daysBetween(yesterday.day, other.day));
  });
});

describe("what's kept of it", () => {
  const day = "2027-01-14";
  const whales = told("salmon-hats", 3);
  const before = { ...EMPTY, flights: 22, met: { "salmon-hats": { n: 1, ok: 0, last: "2026-12-30", got: "2026-12-30" } } };

  it("is where you were with it, when you come back to it", () => {
    const run = startRun("daily", day, [whales, find("louvre-password")!], "jupiter", [], 0);
    const half = lockIn(lockIn(run, keptAs([1, 1, 1])), keptAs([0, 1, 1]));
    const back = resumed(readProgress(JSON.stringify(withOpen(before, half))), "daily", day, find)!;
    expect(back.stops[0]).toEqual(whales);
    expect(standing(whales.wheels, back.locked)).toEqual(standing(whales.wheels, half.locked));
    // Turned right, and left before that was told: that's kept too.
    const whole = lockIn(half, keptAs(whales.wheels.map((w) => w.so) as Try));
    const then = resumed(readProgress(JSON.stringify(withOpen(before, whole))), "daily", day, find)!;
    expect(standing(whales.wheels, then.locked)).toMatchObject({ over: true, ok: true });
  });

  it("is the story's first telling, if you hadn't met it: one that wouldn't open got you", () => {
    const { met: _met, ...rest } = before;
    const newTo = { ...rest, met: {} };
    for (const ok of [true, false]) {
      const p = afterStop(newTo, whales, ok, day);
      expect(p.met["salmon-hats"]).toEqual({ n: 1, ok: Number(ok), last: day, twisted: day, jokes: { own: day } });
      expect(isNew(whales, p.met, dayAfter(day))).toBe(false);
      expect(isRematch(p.met["salmon-hats"], "2027-01-28")).toBe(!ok);
      expect(readProgress(JSON.stringify(p)).met["salmon-hats"]).toEqual(p.met["salmon-hats"]);
      // Told once more, as a Troo or Lie, it has another punch line.
      expect(punched(claim("salmon-hats"), p.met, "2027-01-28").punch).toBe(claim("salmon-hats").back);
    }
  });

  it("says nothing about a story you had met, which comes around as it would have", () => {
    for (const ok of [true, false]) {
      const p = afterStop(before, whales, ok, day);
      expect(p.met["salmon-hats"]).toEqual({ ...before.met["salmon-hats"], twisted: day, jokes: { own: before.met["salmon-hats"]!.last, back: day } });
      expect(p.weeks).toEqual(before.weeks);
      expect(isNew(whales, p.met, dayAfter(day))).toBe(false);
      expect(isRematch(p.met["salmon-hats"], "2027-01-28")).toBe(true);
      expect(readProgress(JSON.stringify(p)).met["salmon-hats"]).toEqual(p.met["salmon-hats"]);
      const later = afterStop(p, claim("salmon-hats"), true, "2027-02-20");
      expect(later.met["salmon-hats"]).toMatchObject({ n: 2, last: "2027-02-20", twisted: day });
    }
    expect(readProgress(JSON.stringify({ ...before, met: { x: { n: 1, ok: 1, last: day, twisted: "soon" } } })).met.x).toEqual({ n: 1, ok: 1, last: day });
  });

  it("pays less for each try it took, takes no star and no help, and shows as a lock", () => {
    expect([1, 2, 3].map(twistedPoints)).toEqual([300, 200, 100]);
    expect(SCORE.twisted).toBe(300);
    const run = startRun("daily", day, [whales, find("louvre-password")!], "jupiter", [], 1);
    expect(canStar(run)).toBe(false);
    expect(canAsk(run)).toBe(false);
    expect(trickOf(whales)).toBeNull();
    const { run: won, points } = answer(run, true, twistedPoints(2));
    expect(points).toBe(200);
    expect(afterAnswer(won, true, points, 2).marks.at(-1)).toMatchObject({ id: "salmon-hats", kind: "twisted", ok: true, points: 200, off: 2 });
    expect(answer(run, false, 0).points).toBe(0);
    expect(gridOf([{ id: "salmon-hats", kind: "twisted", ok: true, points: 200 }, { id: "x", kind: "twisted", ok: false, points: 0 }])).toBe("🔐⚫");
  });

  it("goes to a friend as the Fix the Fib or the Troo or Lie it is, and never as one that fooled you", () => {
    const plain = asTwisted(claims.find((s) => !s.fib) as Claim, 0)!;
    expect(askText(whales)).toContain(claim("salmon-hats").fib ? "near Seattle" : "");
    expect(askText(plain)).toBe(askText(plain.of));
    expect(answerText(plain)).toBe(answerText(plain.of));
    for (const s of all) expect(askText(s)).not.toMatch(/undefined|\[|\|/);
    const lost = dareOf({ stops: [whales], marks: [{ id: "salmon-hats", kind: "twisted", ok: false, points: 0 }] });
    expect(lost?.got ?? false).toBe(false);
  });
});
