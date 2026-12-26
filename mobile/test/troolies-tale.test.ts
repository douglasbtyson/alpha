import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { TALE_ON, planetOf, stopsOf } from "../src/lib/troolies/days";
import { BUILT_IN, idOf, storyOf, tellingOf, toldAs } from "../src/lib/troolies/deck";
import { bent, mended, partsOf } from "../src/lib/troolies/fib";
import { AHEAD, FIRST_DAY, TALE_APART, TALE_FROM, comingUp, dailyFlight, dayAfter, daysBetween, firstFlight, fliesOn, freeFlight, gently, isNew, isRematch, justTold, known, monthOf, rushClaims, steered, type Met } from "../src/lib/troolies/flight";
import { SCORE, afterAnswer, almost, answer, canAsk, canStar, earn, lockIn, startRun, talePoints, trickOf } from "../src/lib/troolies/game";
import { layoutFor, linesAt, saidIn } from "../src/lib/troolies/layout";
import { LINES } from "../src/lib/troolies/lines";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import { CALLED, HEARD, LIES, LINE, WOLVES, asTale, bendable, isTwist, liesIn, listened, pointOf, taleSize, taleSpots, twistOf, wentHow, type Twist } from "../src/lib/troolies/tale";
import { TOPIC_IDS } from "../src/lib/troolies/tricks";
import { headlineOf, type Boss, type Story, type Tale } from "../src/lib/troolies/types";

const TWISTS = [0, 1, 2, 3] as const;
const tellable = BUILT_IN.bosses.filter((s) => s.tale);
const find = (id: string) => storyOf(BUILT_IN, id);
const isTale = (s: Story): s is Tale => s.kind === "tale";
const boss = (id: string) => BUILT_IN.bosses.find((s) => s.id === id)!;
const told = (id: string, twist: Twist) => asTale(boss(id), twist)!;
/** What's kept of a tale: Oo's opening, and then each line let go on ("g") or called a lie ("l"). */
const kept = (calls: string) => [HEARD, ...[...calls].map((c) => (c === "l" ? CALLED : HEARD))];
/** Somebody who hears all of its lies, and doubts nothing else. */
const keen = (t: Tale) => t.lines.map((_l, i) => (t.bent.includes(i) ? "l" : "g")).join("");

describe("the tales Oo tells", () => {
  it("are of every Big One that isn't for a season: an opening, and four lines, two of which can be bent", () => {
    expect(tellable.map((s) => s.id)).toEqual(BUILT_IN.bosses.filter((s) => !s.months).map((s) => s.id));
    expect(tellable.length).toBeGreaterThanOrEqual(30);
    for (const s of tellable) {
      const { opens, lines } = s.tale!;
      expect(opens, s.id).not.toMatch(/[[\]|]/);
      expect(lines, s.id).toHaveLength(4);
      expect(bendable(s), s.id).toHaveLength(2);
      for (const [i, l] of lines.entries()) {
        const parts = partsOf(l.say);
        const bits = parts.filter((p) => p.fib !== undefined);
        // One bit of a line at the most, and what it owns up to only where there's something to own up to.
        expect(bits.length, l.say).toBe(bendable(s).includes(i) ? 1 : 0);
        expect(Boolean(l.caught), l.say).toBe(bits.length === 1);
        if (bits.length) expect(bits[0]!.fib!.toLowerCase()).not.toBe(bits[0]!.text.toLowerCase());
        expect(l.caught).not.toBe(l.so);
      }
    }
  });

  it("are short, in the app's own spelling, and never say the same thing twice", () => {
    const remarks: string[] = [];
    const sentences: string[] = [];
    for (const { tale } of tellable) {
      const { opens, lines, punch, story } = tale!;
      expect(opens.length, opens).toBeLessThanOrEqual(90);
      expect(punch.length, punch).toBeLessThanOrEqual(48);
      expect(story.length, story).toBeLessThanOrEqual(170);
      for (const l of lines) {
        const parts = partsOf(l.say);
        for (const said of [bent(parts), mended(parts)]) expect(said.length, said).toBeLessThanOrEqual(86);
        for (const says of [l.so, l.caught ?? ""]) expect(says.length, says).toBeLessThanOrEqual(44);
        remarks.push(l.so, ...(l.caught ? [l.caught] : []));
        sentences.push(mended(parts));
      }
      sentences.push(opens, punch, story);
    }
    for (const text of [...remarks, ...sentences]) expect(text).not.toMatch(/['"]|—| {2}|\bviral|\bscoop|undefined/i);
    expect(new Set(remarks).size).toBe(remarks.length);
    expect(new Set(sentences).size).toBe(sentences.length);
    // The card's joke isn't one the Big One has told already.
    for (const s of tellable) expect([s.punch, s.again?.punch]).not.toContain(s.tale!.punch);
  });

  it("are told with a lie, two, or none, and mended when it's over", () => {
    for (const s of tellable) {
      const [a, b] = bendable(s) as [number, number];
      const tales = TWISTS.map((t) => asTale(s, t)!);
      expect(tales.map((t) => t.bent)).toEqual([[], [a], [b], [a, b]]);
      for (const t of tales) {
        expect(t).toMatchObject({ kind: "tale", id: s.id, title: s.title, opens: s.tale!.opens, punch: s.tale!.punch, story: s.tale!.story, source: s.source, topic: s.topic });
        expect(t.of).toBe(s);
        expect(headlineOf(t)).toBe(s.title);
        for (const own of ["intro", "steps", "dare", "won", "again", "tale"]) expect(t).not.toHaveProperty(own);
        for (const [i, l] of t.lines.entries()) {
          const written = s.tale!.lines[i]!;
          expect(mended(l.parts)).toBe(mended(partsOf(written.say)));
          expect(bent(l.parts)).toBe(t.bent.includes(i) ? bent(partsOf(written.say)) : mended(l.parts));
          expect(l.says).toBe(t.bent.includes(i) ? written.caught : written.so);
        }
      }
    }
    // One that comes around with its second round tells the same tale, of the story itself.
    const again = { ...boss("chess-robot"), first: boss("chess-robot"), intro: "Round two." } as Boss;
    expect(asTale(again, 1)!.of).toBe(boss("chess-robot"));
    expect(asTale(BUILT_IN.bosses.find((s) => !s.tale)!, 1)).toBeNull();
  });

  it("have one lie the first time and none the second, and after that one, two or none, never the same three times running", () => {
    const rand = (fortnight: number) => seeded(fortnight * 31 + 5)();
    expect([0, 1].map((had) => liesIn(had, 17, rand))).toEqual([1, 0]);
    const many = Array.from({ length: 6 * 80 }, (_, nth) => liesIn(9, nth, rand));
    const part = (lies: number) => many.filter((x) => x === lies).length / many.length;
    expect([0, 1, 2].map(part).map((x) => Math.round(x * 100))).toEqual([17, 50, 33]);
    many.forEach((lies, i) => expect(i > 1 && lies === many[i - 1] && lies === many[i - 2], String(i)).toBe(false));
    // Nor is it the same every two weeks.
    expect(new Set(Array.from({ length: 80 }, (_, two) => many.slice(two * 6, two * 6 + 6).join(""))).size).toBeGreaterThan(4);
    // With one lie, it's in either of the two lines that can have it.
    const either = seeded(7);
    const ones = Array.from({ length: 1000 }, () => twistOf(1, either));
    expect(new Set(ones)).toEqual(new Set([1, 2]));
    expect(ones.filter((t) => t === 1).length / ones.length).toBeCloseTo(0.65, 1);
    // All in all, none of a tale's lines is a lie so much more often than the others that it's worth knowing which: about three in ten.
    const share = [0, 1, 2, 3].map((line) => tellable.flatMap((s) => [1, 1, 1, 2, 2, 0].map((lies, i) => (i < 3 ? 0.65 * Number(asTale(s, 1)!.bent.includes(line)) + 0.35 * Number(asTale(s, 2)!.bent.includes(line)) : Number(asTale(s, twistOf(lies, either))!.bent.includes(line))))).reduce((a, b) => a + b, 0) / (6 * tellable.length));
    for (const x of share) expect(x, share.join(" ")).toBeGreaterThan(0.2);
    for (const x of share) expect(x, share.join(" ")).toBeLessThan(0.36);
    expect([0, 2].map((lies) => twistOf(lies, either))).toEqual([0, 3]);
    expect(TWISTS.every(isTwist)).toBe(true);
    expect([4, -1, 1.5, NaN].some(isTwist)).toBe(false);
  });
});

describe("listening to one", () => {
  const one = told("carrots-night-vision", 1);
  const two = told("carrots-night-vision", 3);
  const none = told("carrots-night-vision", 0);
  const [a, b] = bendable(boss("carrots-night-vision")) as [number, number];

  it("goes a line at a time, and is done after the last one", () => {
    expect(listened(one, [])).toMatchObject({ begun: false, answered: 0, over: false, ok: false });
    expect(listened(one, [HEARD])).toMatchObject({ begun: true, answered: 0, over: false });
    expect(listened(one, kept("g"))).toMatchObject({ answered: 1, over: false });
    for (const t of [one, two, none]) {
      const all = kept(keen(t));
      const need = t.bent.length === LIES ? t.bent[LIES - 1]! + 1 : 4;
      expect(listened(t, all.slice(0, need)).over).toBe(false);
      expect(listened(t, all.slice(0, need + 1))).toMatchObject({ answered: need, caught: t.bent, wolf: [], by: [], over: true, ok: true });
    }
    // Whatever else is kept, by some mistake, isn't an answer.
    expect(listened(one, [...kept(keen(one)), CALLED, CALLED])).toEqual(listened(one, kept(keen(one))));
  });

  it("has nothing left to ask once both its lies are out: the rest of it is so", () => {
    const early = tellable.map((s) => asTale(s, 3)!).find((t) => t.bent[1]! < 3)!;
    const [a1, b1] = early.bent as [number, number];
    const calls = Array.from({ length: b1 + 1 }, (_, i) => (i === a1 || i === b1 ? "l" : "g")).join("");
    expect(listened(early, kept(calls))).toMatchObject({ answered: b1 + 1, caught: [a1, b1], over: true, ok: true });
    expect(LIES).toBe(2);
    for (const s of tellable) for (const x of TWISTS) expect(asTale(s, x)!.bent.length).toBeLessThanOrEqual(LIES);
  });

  it("is lost when a lie got by, which nothing says until it's over", () => {
    const by = listened(two, kept("gggg"));
    expect(by).toMatchObject({ by: [a, b], caught: [], over: true, ok: false });
    const half = two.lines.map((_l, i) => (i === a ? "l" : "g")).join("");
    expect(listened(two, kept(half))).toMatchObject({ by: [b], caught: [a], ok: false });
    expect(listened(none, kept("gggg"))).toMatchObject({ by: [], ok: true });
  });

  it("lets you doubt one true line, for less, and not two", () => {
    expect(WOLVES).toBe(2);
    const [x, y] = one.lines.map((_l, i) => i).filter((i) => !one.bent.includes(i)) as [number, number];
    const doubting = (...lines: number[]) => one.lines.map((_l, i) => (one.bent.includes(i) || lines.includes(i) ? "l" : "g")).join("");
    expect(listened(one, kept(doubting(x)))).toMatchObject({ caught: [a], wolf: [x], over: true, ok: true });
    const quit = listened(one, kept(doubting(x, y).slice(0, y + 1)));
    expect(quit).toMatchObject({ wolf: [x, y], over: true, ok: false });
  });

  it("pays each lie as it's caught, and the rest at its end, where a tale without one pays as much as one with one", () => {
    const all = (lies: number, wolf = 0) => lies * SCORE.taleLie + talePoints(lies, wolf);
    expect([0, 1, 2].map((lies) => all(lies))).toEqual([200, 200, 300]);
    expect([0, 1, 2].map((lies) => all(lies, 1))).toEqual([150, 150, 250]);
    // There's something in it for getting to the end, whatever was doubted on the way.
    for (const lies of [0, 1, 2]) expect(talePoints(lies, WOLVES - 1)).toBeGreaterThan(0);
  });

  it("says how it went, in words that are so, and points at the line it hung on", () => {
    const seen = new Set<string>();
    for (const t of tellable.flatMap((s) => TWISTS.map((x) => asTale(s, x)!)))
      for (let n = 0; n < 16; n++) {
        const calls = [...n.toString(2).padStart(4, "0")].map((c) => (c === "1" ? "l" : "g"));
        let k = kept("");
        for (const c of calls) if (!listened(t, k).over) k = [...k, c === "l" ? CALLED : HEARD];
        const how = listened(t, k);
        expect(how.over).toBe(true);
        const says = wentHow(t, how);
        seen.add(says);
        expect(says.length, says).toBeLessThanOrEqual(33);
        const line = pointOf(t, how);
        const lied = t.bent.includes(line);
        if (how.wolf.length >= WOLVES) {
          expect(how.wolf).toContain(line);
          expect(says === "There was no lie in it.").toBe(!t.bent.length);
          const ahead = t.bent.filter((i) => i >= how.answered).length;
          expect(/to come/.test(says)).toBe(ahead > 0);
          expect(/got by/.test(says)).toBe(how.by.length > 0);
          expect(/caught/.test(says)).toBe(how.caught.length > 0);
          expect(/[Tt]wo lies|One lie .*, one /.test(says)).toBe(t.bent.length === 2);
        } else if (!how.ok) {
          expect(how.by).toContain(line);
          expect(says).toBe(t.bent.length === 1 ? "There was a lie in it." : how.by.length === 2 ? "Two lies. Both got by." : "Two lies. One got by.");
        } else {
          expect(lied).toBe(t.bent.length > 0);
          expect(says.includes("truth") || says.includes("You found one")).toBe(how.wolf.length === 1);
        }
      }
    // Every way it can go was gone through here.
    expect(seen).toEqual(new Set(["There was no lie in it.", "The lie was still to come.", "And the lie got by.", "You’d caught the lie, too.", "Two lies were still to come.", "And two lies got by.", "One lie caught, one to come.", "One lie caught, one got by.", "One lie got by, one to come.", "There was a lie in it.", "Two lies. Both got by.", "Two lies. One got by.", "Not one lie in it.", "No lie in it. You found one.", "You caught the lie.", "You caught the lie. And a truth.", "Two lies, both caught.", "Caught both lies. And a truth."]));
  });

  it("has something to say about each way it can go, that fits", () => {
    for (const pool of ["heckled", "trueStory", "spun", "wolf"] as const) for (const s of LINES[pool]) expect(s.length, s).toBeLessThanOrEqual(13);
    for (const pool of ["heckledOo", "trueStoryOo", "spunOo", "wolfOo"] as const) for (const s of LINES[pool]) expect(s.length, s).toBeLessThanOrEqual(28);
  });
});

describe("a tale on the screen", () => {
  const phones = [
    { w: 320, h: 568, top: 20, bottom: 0 }, { w: 375, h: 667, top: 20, bottom: 0 }, { w: 375, h: 812, top: 50, bottom: 34 }, { w: 393, h: 852, top: 59, bottom: 34 },
    { w: 430, h: 932, top: 59, bottom: 34 }, { w: 744, h: 1133, top: 24, bottom: 20 }, { w: 1032, h: 1376, top: 24, bottom: 20 },
  ];
  const SIZES = [19.5, 19, 18.5, 18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5, 14, 13.5, 13, 12.5, 12];

  it("fits on every iPhone, however it's told, over the fire and Oo", () => {
    for (const phone of phones) {
      const l = layoutFor(phone);
      const spots = taleSpots(l);
      const box = l.small ? LINE.small : LINE.large;
      for (const s of tellable)
        for (const t of [asTale(s, 0)!, asTale(s, 3)!]) {
          const size = taleSize(t, spots, l.small, SIZES);
          expect(size, `${s.id} at ${phone.w}`).toBeGreaterThanOrEqual(phone.w === 320 ? 12.5 : 15);
          const rows = (text: string) => linesAt(text, spots.width - 2 * box.side, size) * size * LINE.lead;
          const tall = t.lines.reduce((h, { parts }) => h + box.gap + 2 * box.over + rows(bent(parts)), rows(t.opens));
          expect(tall, `${s.id} at ${phone.w}`).toBeLessThanOrEqual(spots.room);
        }
      // Oo and its fire stand between the lines and the buttons, clear of both.
      expect(spots.oo.top).toBeGreaterThan(spots.top + spots.room);
      expect(spots.fire.y).toBeLessThan(l.next.y);
      expect(spots.oo.top + spots.oo.size).toBeLessThan(spots.fire.y);
    }
  });

  it("is the same size however it's bent, so nothing gives that away", () => {
    const l = layoutFor(phones[1]!);
    for (const s of tellable) expect(new Set(TWISTS.map((t) => taleSize({ opens: s.tale!.opens, lines: asTale(s, 3)!.lines.map((x, i) => (t & 1 ? x : { ...x, parts: asTale(s, 3)!.lines[i]!.parts })) }, taleSpots(l), l.small, SIZES))).size).toBe(1);
  });

  it("answers a call in the room of the two buttons", () => {
    for (const phone of phones) {
      const l = layoutFor(phone);
      const { width } = taleSpots(l);
      for (const s of tellable)
        for (const line of s.tale!.lines)
          for (const says of [line.so, line.caught ?? line.so]) {
            const sizes = l.small ? [18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5, 14] : [21, 20.5, 20, 19.5, 19, 18.5, 18, 17.5, 17, 16.5, 16];
            const fits = saidIn(says, width - 4 - (l.small ? 28 : 36), l.next.h - 8, sizes);
            expect(fits.text.split("\n").length * fits.size * 1.24, `${says} at ${phone.w}`).toBeLessThanOrEqual(l.next.h - 8);
          }
    }
  });
});

describe("when Oo tells one", () => {
  /** Somebody who flies every day's flight, as the game keeps it. */
  const flown = (() => {
    const met: Record<string, Met> = {};
    const out: { day: string; dealt: Story[]; flight: Story[]; before: Record<string, Met> }[] = [];
    for (let n = 0, day = FIRST_DAY; n < 400; n++, day = dayAfter(day)) {
      const dealt = n ? dailyFlight(BUILT_IN, day, null, met) : gently(firstFlight(BUILT_IN));
      const flight = known(dealt, n);
      out.push({ day, dealt, flight, before: { ...met } });
      for (const s of flight) met[s.id] = isTale(s) ? { ...met[s.id]!, tale: day } : { ...met[s.id], n: (met[s.id]?.n ?? 0) + 1, ok: (met[s.id]?.ok ?? 0) + 1, last: day };
    }
    return out;
  })();
  const nights = flown.flatMap(({ day, flight, before }, n) => flight.filter(isTale).map((tale) => ({ n, day, tale, flight, before })));

  it("is from somebody's third week on, three days a week, in the place of the day's Pop the Lie", () => {
    expect(TALE_FROM).toBe(14);
    expect(nights[0]!.n).toBeGreaterThanOrEqual(TALE_FROM);
    expect(nights[0]!.n).toBeLessThan(TALE_FROM + 4);
    for (const { day, flight, tale } of nights) {
      const planet = planetOf(day).id;
      expect(TALE_ON.has(planet)).toBe(true);
      expect(stopsOf(planet, "tale")).toBe(1);
      expect(flight.filter(isTale)).toHaveLength(1);
      expect(tale.instead).toBeDefined();
      // Never where the day's own story or the week's news would have been.
      expect(tale.instead!.months ?? tale.instead!.fresh).toBeUndefined();
      expect(["trio", "claim"]).toContain(tale.instead!.kind);
      expect(new Set(flight.map((s) => s.id)).size).toBe(flight.length);
      expect(flight.at(-1)!.kind).toBe("boss");
    }
    expect(nights.filter(({ tale }) => tale.instead!.kind === "trio").length / nights.length).toBeGreaterThan(0.9);
    // Nearly every one of those days has one, all year long.
    const days = flown.filter(({ day }, n) => n >= TALE_FROM && TALE_ON.has(planetOf(day).id));
    expect(nights.length / days.length).toBeGreaterThan(0.9);
    for (const planet of ["sun", "mars", "jupiter", "venus", "open"] as const) expect(stopsOf(planet === "open" ? null : planet, "tale")).toBe(0);
  });

  it("is a Pop the Lie, or whatever it stands in for, to somebody who's newer than that", () => {
    const { flight, tale } = nights[0]!;
    const newer = known(flight, TALE_FROM - 1);
    expect(newer.some(isTale)).toBe(false);
    expect(newer).toHaveLength(flight.length);
    expect(newer[flight.indexOf(tale)]).toBe(tale.instead);
    for (const { flight: early } of flown.slice(0, TALE_FROM)) expect(early.some(isTale)).toBe(false);
  });

  it("is of a Big One you've met, though not just now, nor one that's about to come around", () => {
    for (const { n, day, tale, before } of nights) {
      const had = before[tale.id];
      expect(had, tale.id).toBeDefined();
      expect(daysBetween(had!.last, day), `${tale.id} on ${day}`).toBeGreaterThanOrEqual(TALE_APART);
      for (const later of flown.slice(n + 1, n + TALE_APART)) expect(later.flight.filter((s) => s.kind === "boss").map((s) => s.id), `after ${day}`).not.toContain(tale.id);
      // Nor of one whose number or year came by in the last days.
      expect(justTold(BUILT_IN, before, day, 4)(tale)).toBe(false);
    }
  });

  it("tells every one of them before it tells one again, weeks later", () => {
    const ids = nights.map(({ tale }) => tale.id);
    const all = new Set(ids);
    expect(all.size).toBeGreaterThanOrEqual(tellable.length - 1);
    expect(new Set(ids.slice(0, 24)).size).toBe(24);
    for (const [i, id] of ids.entries()) {
      const last = ids.lastIndexOf(id, i - 1);
      if (last >= 0 && i > 0) expect(daysBetween(nights[last]!.day, nights[i]!.day), id).toBeGreaterThanOrEqual(45);
    }
  });

  it("has exactly one lie the first time, none the second, and a mix of none, one and two after that", () => {
    const lies = nights.map(({ tale }) => tale.bent.length);
    expect(lies.slice(0, 2)).toEqual([1, 0]);
    lies.slice(2).forEach((x, i, all) => expect(i > 1 && x === all[i - 1] && x === all[i - 2], nights[i + 2]!.day).toBe(false));
    for (const k of [0, 1, 2]) expect(lies.filter((x) => x === k).length, String(k)).toBeGreaterThan(nights.length * 0.1);
    // The same day's flight is told the same way, however often it's dealt.
    const { day, before, tale } = nights[5]!;
    expect(dailyFlight(BUILT_IN, day, null, before).find(isTale)).toEqual(tale);
  });

  it("isn't in a Rush, nor on a free flight, which keeps off its Big One for a week", () => {
    const { n, day, tale } = nights[8]!;
    const met = { ...flown[n + 1]!.before };
    const after = dayAfter(day);
    const how = { met, month: monthOf(after), rand: seeded(3), today: after, soon: comingUp(BUILT_IN, after, met) };
    for (let i = 0; i < 40; i++) {
      const free = freeFlight(BUILT_IN, how);
      expect(free.some(isTale)).toBe(false);
      expect(free.filter((s) => s.kind === "boss").map((s) => s.id)).not.toContain(tale.id);
      expect(steered(free, BUILT_IN, TOPIC_IDS[i % TOPIC_IDS.length]!, how).some(isTale)).toBe(false);
    }
    expect(rushClaims(BUILT_IN, how).some((s) => s.kind !== "claim")).toBe(false);
    expect(AHEAD).toBeGreaterThan(5);
  });

  it("isn't promised to anybody, and what's coming up counts what it stands in for", () => {
    const { n, day, tale } = nights[3]!;
    const yesterday = flown[n - 1]!;
    expect(fliesOn(BUILT_IN, tale.id, yesterday.day, yesterday.before)).toBeNull();
    const soon = comingUp(BUILT_IN, yesterday.day, yesterday.before);
    expect(soon.get(tale.instead!.id) ?? 99).toBeLessThanOrEqual(daysBetween(yesterday.day, day));
  });
});

describe("what's kept of a tale", () => {
  const day = "2027-01-11";
  const chess = told("chess-robot", 3);
  const before = { ...EMPTY, flights: 18, met: { "chess-robot": { n: 1, ok: 1, last: "2026-12-30", got: "2026-12-30" } } };

  it("goes by a name of its own, with how it was told", () => {
    for (const t of TWISTS) {
      const s = told("chess-robot", t);
      expect(tellingOf(s)).toBe(`chess-robot@${t}`);
      expect(idOf(tellingOf(s))).toBe("chess-robot");
      expect(toldAs(tellingOf(s), find)).toEqual(s);
    }
    // One that can't be is the Big One itself.
    expect(toldAs("chess-robot@7", find)).toMatchObject({ kind: "boss" });
    expect(toldAs("louvre-password@1", find)).toMatchObject({ kind: "claim" });
  });

  it("is where you were in it, when you come back to it", () => {
    const run = startRun("daily", day, [chess, find("louvre-password")!], "moon", [], 0);
    const half = [...kept("gl")].reduce((r, n) => lockIn(r, n), run);
    expect(half.locked).toEqual([HEARD, HEARD, CALLED]);
    const back = resumed(readProgress(JSON.stringify(withOpen(before, half))), "daily", day, find)!;
    expect(back.stops[0]).toEqual(chess);
    expect(listened(chess, back.locked)).toEqual(listened(chess, half.locked));
    // Heard to its end and left before the card came: that's kept too.
    const whole = [...kept("glgg")].reduce((r, n) => lockIn(r, n), run);
    const then = resumed(readProgress(JSON.stringify(withOpen(before, whole))), "daily", day, find)!;
    expect(listened(chess, then.locked).over).toBe(true);
  });

  it("says nothing about the Big One, which comes around as it would have", () => {
    for (const ok of [true, false]) {
      const p = afterStop(before, chess, ok, day);
      expect(p.met["chess-robot"]).toEqual({ ...before.met["chess-robot"], tale: day });
      expect(p.weeks).toEqual(before.weeks);
      expect(isNew(chess, p.met, dayAfter(day))).toBe(false);
      expect(isRematch(p.met["chess-robot"], dayAfter(day))).toBe(isRematch(before.met["chess-robot"], dayAfter(day)));
      expect(readProgress(JSON.stringify(p)).met["chess-robot"]).toEqual(p.met["chess-robot"]);
      // And it's still known once the Big One has come by again.
      const later = afterStop(p, boss("chess-robot"), true, "2027-02-20");
      expect(later.met["chess-robot"]).toMatchObject({ n: 2, last: "2027-02-20", tale: day });
    }
    // Something that isn't a day is no day.
    expect(readProgress(JSON.stringify({ ...before, met: { x: { n: 1, ok: 1, last: day, tale: "soon" } } })).met.x).toEqual({ n: 1, ok: 1, last: day });
  });

  it("pays, takes no star and no help, and shows as a fire", () => {
    const run = startRun("daily", day, [chess, find("louvre-password")!], "moon", [], 1);
    expect(canStar(run)).toBe(false);
    expect(canAsk(run)).toBe(false);
    expect(trickOf(chess)).toBeNull();
    const { run: won, points } = answer(run, true, talePoints(0, 1));
    expect(points).toBe(150);
    expect(afterAnswer(won, true, points, 1).marks.at(-1)).toMatchObject({ id: "chess-robot", kind: "tale", ok: true, points: 150, off: 1 });
    expect(answer(run, false, 0).points).toBe(0);
    expect(gridOf([{ id: "chess-robot", kind: "tale", ok: true, points: 200 }, { id: "x", kind: "tale", ok: false, points: 0 }])).toBe("🔥⚫");
  });

  it("keeps what a caught lie paid, whatever gets by later; and one of two caught is a near miss", () => {
    // Three in a row before it: triple points here, and they stay triple all through the tale.
    const run = { ...startRun("daily", day, [chess, find("louvre-password")!], "saturn", [], 0), streak: 3, score: 1000 };
    const one = earn(lockIn(run, CALLED), SCORE.taleLie);
    expect(one).toMatchObject({ points: 300, times: 3 });
    expect(one.run).toMatchObject({ score: 1300, earned: 300, streak: 3, lit: run.lit });
    // Left there, and back again: it isn't paid twice, nor lost.
    const back = resumed(readProgress(JSON.stringify(withOpen(before, one.run))), "daily", day, find)!;
    expect(back).toMatchObject({ score: 1300, earned: 300 });
    // The other one got by: the streak is over, and the light only flickers.
    expect(almost(one.run, 1)).toBe(true);
    const lost = answer(one.run, false, 0, almost(one.run, 1));
    expect(lost).toMatchObject({ points: 0, lost: null, held: 2 });
    const past = afterAnswer(lost.run, false, lost.points, 1);
    expect(past).toMatchObject({ score: 1300, earned: 0, streak: 0, lit: [true, true, true] });
    expect(past.marks).toEqual([{ id: "chess-robot", kind: "tale", ok: false, points: 300, off: 1 }]);
    // With a true one doubted besides, or none caught at all, it goes out.
    expect(almost(one.run, 2)).toBe(false);
    expect(almost(run, 1)).toBe(false);
    // Both caught: the end pays on top, and its mark has it all.
    const two = earn(lockIn(one.run, CALLED), SCORE.taleLie);
    const { run: won, points } = answer(two.run, true, talePoints(2, 0));
    expect(points).toBe(300);
    expect(afterAnswer(won, true, points, 0)).toMatchObject({ score: 1900, streak: 4, marks: [{ ok: true, points: 900 }] });
  });

  it("goes to a friend as the Big One it's told of", () => {
    expect(askText(chess)).toBe(askText(chess.of));
    expect(answerText(chess)).toBe(answerText(chess.of));
    expect(dareOf({ stops: [chess], marks: [{ id: "chess-robot", kind: "tale", ok: false, points: 0 }] })).toBeNull();
  });
});
