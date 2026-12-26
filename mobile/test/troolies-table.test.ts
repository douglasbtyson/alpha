import { describe, expect, it } from "vitest";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { FIRST_DAY, answeredOn, inPlayOrder, inSeason, isRematch, punched } from "../src/lib/troolies/flight";
import { lineWidth, linesAt, sizeIn } from "../src/lib/troolies/layout";
import { LOOKS } from "../src/lib/troolies/looks";
import { EMPTY, afterStop, readProgress, withHeard } from "../src/lib/troolies/progress";
import { ABOUT_YOU, Called, DARES, OWN_LIE, PEOPLE, VOICES, called, crowned, dealTable, eachOf, funOf, hatsOn, heardAtATable, lapsFor, madeUp, mentions, ownLaps, placeOf, ranked, scores, soundsLike, stakes, sweep, toldBy, type Turn } from "../src/lib/troolies/table";
import { seeded } from "../src/lib/stars";

const claims = BUILT_IN.claims;
const how = (seed: number, over: Partial<Parameters<typeof dealTable>[3]> = {}) => ({ met: {}, month: 6, rand: seeded(seed), ...over });
const ids = (turns: readonly Turn[]) => turns.flatMap((t) => t.claims.map((c) => c.id));

describe("the hats", () => {
  it("are twelve of Oo's looks, no two alike", () => {
    for (const day of ["2026-12-10", "2026-12-24", "2026-12-31", "2027-06-02"]) {
      const hats = hatsOn(day);
      expect(hats).toHaveLength(12);
      expect(new Set(hats.map((h) => h.id)).size).toBe(12);
      expect(new Set(hats.map((h) => h.name)).size).toBe(12);
      for (const h of hats) expect(LOOKS.some((x) => x.id === h.id)).toBe(true);
    }
    expect(hatsOn("2026-12-10").length).toBeGreaterThanOrEqual(PEOPLE.most);
  });

  it("have a seasonal one first while it's in season", () => {
    // (Never "Santa": he could end up the biggest liar in front of a nine-year-old.)
    expect(hatsOn("2026-12-24")[0]).toEqual({ id: "santa", name: "Elf" });
    expect(hatsOn("2026-12-31")[0]!.name).toBe("Party Hat");
    expect(hatsOn("2027-06-02").some((h) => h.id === "santa")).toBe(false);
  });

  it("go by a name that reads right in a sentence", () => {
    const [elf, pilot] = hatsOn("2026-12-24");
    expect(called(elf!)).toBe("the Elf");
    expect(Called(pilot!)).toBe("The Pilot");
  });
});

describe("dealing", () => {
  const deals = Array.from({ length: 40 }, (_, i) => dealTable(BUILT_IN, 6, 1, how(i + 1)));

  it("gives everybody a turn with a script and one without, and few people more of those", () => {
    expect([2, 3, 4, 5, 8].map((n) => lapsFor(n, "both"))).toEqual([{ script: 1, own: 2 }, ...Array(4).fill({ script: 1, own: 1 })]);
    // Without any script: about as long.
    expect([2, 3, 4, 5, 8].map((n) => lapsFor(n, "own"))).toEqual([3, 2, 2, 1, 1].map((own) => ({ script: 0, own })));
    for (let n = PEOPLE.least; n <= PEOPLE.most; n += 1) expect(dealTable(BUILT_IN, n, 1, how(n)).map((t) => t.liar)).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(dealTable(BUILT_IN, 3, 2, how(1)).map((t) => t.liar)).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it("never brings back what a table has had while there's anything else, for many rounds in a row", () => {
    let met = {};
    const had = new Set<string>();
    for (let round = 0; round < 6; round += 1) {
      const got = ids(dealTable(BUILT_IN, 4, 1, how(round + 5, { met }), heardAtATable(met)));
      for (const id of got) expect(had.has(id), `${id} in round ${round + 1}`).toBe(false);
      got.forEach((id) => had.add(id));
      met = withHeard({ ...EMPTY, met }, claims.filter((c) => got.includes(c.id)), "2026-12-31").met;
    }
    // Once it has had them all, it goes on with the lot.
    const all = Object.fromEntries(claims.map((c) => [c.id, { n: 0, ok: 0, last: "2026-12-01" }]));
    expect(dealTable(BUILT_IN, 8, 1, how(4, { met: all }), heardAtATable(all))).toHaveLength(8);
  });

  it("puts three things about one topic on the cards, one of them a lie or none, and never repeats one", () => {
    for (const turns of deals) {
      for (const t of turns) {
        expect(t.items.map((x) => x.text)).toEqual(t.claims.map((c) => c.say));
        expect(new Set(t.claims.map((c) => c.topic)).size).toBe(1);
        expect(t.claims.filter((c) => !c.troo)).toHaveLength(t.lie === null ? 0 : 1);
        if (t.lie !== null) expect(t.claims[t.lie]!.troo).toBe(false);
      }
      expect(new Set(ids(turns)).size).toBe(18);
      for (let i = 1; i < turns.length; i += 1) expect(turns[i]!.claims[0]!.topic).not.toBe(turns[i - 1]!.claims[0]!.topic);
    }
  });

  it("now and then has no lie at all, but never on the first turn", () => {
    expect(deals.every((turns) => turns[0]!.lie !== null)).toBe(true);
    const later = deals.flatMap((turns) => turns.slice(1));
    const honest = later.filter((t) => t.lie === null).length / later.length;
    expect(honest).toBeGreaterThan(0.15);
    expect(honest).toBeLessThan(0.35);
    // There's always one to doubt, or nobody would put up a finger.
    for (const t of later) if (t.lie === null) expect(Math.min(...t.claims.map(soundsLike))).toBeLessThan(45);
  });

  it("doesn't always put the lie in the same place", () => {
    const at = [0, 0, 0];
    for (const t of deals.flat()) if (t.lie !== null) at[t.lie]! += 1;
    for (const n of at) expect(n).toBeGreaterThan(40);
  });

  it("can't be beaten by picking the one that sounds the most normal, nor the least", () => {
    const lies = deals.flat().filter((t) => t.lie !== null);
    const by = (better: (a: number, b: number) => boolean) => lies.filter((t) => t.claims.every((c, i) => i === t.lie || better(soundsLike(t.claims[t.lie!]!), soundsLike(c)))).length / lies.length;
    expect(by((a, b) => a > b)).toBeLessThan(0.45);
    expect(by((a, b) => a < b)).toBeLessThan(0.45);
    // (The people who found out by themselves were right 30 times out of 34.)
    const places = lies.map((t) => placeOf(t.claims[t.lie!]!, t.claims.filter((c) => c.troo)));
    for (const [from, to] of [[0, 0.7], [0.7, 1.3], [1.3, 2.01]] as const) expect(places.filter((p) => p >= from && p < to).length / places.length).toBeGreaterThan(0.2);
  });

  it("opens with a silly one", () => {
    const fun = (t: Turn) => t.claims.reduce((n, c) => n + funOf(c), 0) / 3;
    for (const turns of deals) expect(fun(turns[0]!)).toBeGreaterThan(4);
  });

  it("tells the ones nobody has met first, and leaves out the ones coming up", () => {
    const half = Object.fromEntries(claims.filter((_, i) => i % 2 === 0).map((c) => [c.id, { n: 1, ok: 1, last: "2026-12-01" }]));
    const soon = new Map(claims.slice(1, 40).map((c) => [c.id, 1]));
    for (let seed = 1; seed <= 12; seed += 1) {
      const got = ids(dealTable(BUILT_IN, 4, 1, how(seed, { met: half, soon })));
      for (const id of got) {
        expect(half[id]).toBeUndefined();
        expect(soon.has(id)).toBe(false);
      }
    }
  });

  it("keeps to the season", () => {
    for (const month of [3, 12]) for (const id of ids(dealTable(BUILT_IN, 8, 1, how(month, { month })))) expect(inSeason(claims.find((c) => c.id === id)!, month)).toBe(true);
  });

  it("still deals when every story has been met", () => {
    const all = Object.fromEntries(claims.map((c, i) => [c.id, { n: 1 + (i % 3), ok: 1, last: "2026-12-01" }]));
    const turns = dealTable(BUILT_IN, 8, 1, how(4, { met: all }));
    expect(turns).toHaveLength(8);
    expect(new Set(ids(turns)).size).toBe(24);
  });

  it("dares everybody something else, on two lines of a small phone at the most", () => {
    const turns = dealTable(BUILT_IN, 8, 1, how(9));
    const plain = turns.map((t) => t.dares[0]!).filter((d) => d !== OWN_LIE);
    expect(new Set(plain).size).toBe(plain.length);
    // Two to swap it for, one of them with a voice.
    for (const t of turns) {
      expect(new Set(t.dares).size).toBe(3);
      expect(t.dares.filter((d) => VOICES.includes(d))).toHaveLength(1);
    }
    for (const all of [DARES, VOICES, [OWN_LIE]]) {
      expect(new Set(all).size).toBe(all.length);
      for (const d of all) expect(lineWidth(d) * 14, d).toBeLessThan(339);
    }
  });

  it("dares them to make up a lie of their own whenever there's one to swap for, and never on the first turn", () => {
    for (const turns of deals) turns.forEach((t, i) => expect(t.dares.includes(OWN_LIE)).toBe(i > 0 && t.lie !== null));
    // Nor between two of you: the other one votes on a screen with Oo's lie on it, and that's the one nobody read out.
    for (let n = 1; n < 20; n++) for (const t of dealTable(BUILT_IN, 2, 3, how(n))) expect(t.dares).not.toContain(OWN_LIE);
    const could = deals.flatMap((turns) => turns.slice(1)).filter((t) => t.lie !== null);
    const first = could.filter((t) => t.dares[0] === OWN_LIE).length / could.length;
    expect(first).toBeGreaterThan(0.25);
    expect(first).toBeLessThan(0.55);
    // Then nobody has heard Oo's: a true one's story is told in its place.
    const t = could.find((x) => x.dares[0] === OWN_LIE)!;
    expect([madeUp(t, { dared: true }), madeUp(t, {}), madeUp(t, undefined), madeUp({ ...t, dares: [DARES[0]!] }, { dared: true })]).toEqual([true, false, false, false]);
    expect(toldBy(t, true).troo).toBe(true);
    expect(toldBy(t, false)).toBe(t.claims[t.lie!]);
  });

  it("tells two people the story of the one that was doubted, when it was troo", () => {
    const honest = deals.flat().find((t) => t.lie === null)!;
    for (const i of [0, 1, 2]) expect(toldBy(honest, false, i)).toBe(honest.claims[i]);
    const lying = deals.flat().find((t) => t.lie !== null)!;
    for (const i of [0, 1, 2]) expect(toldBy(lying, false, i)).toBe(lying.claims[lying.lie!]);
  });

  it("tells the lie's story, or that of the one that was hardest to believe", () => {
    for (const t of deals.flat()) {
      const main = toldBy(t);
      if (t.lie !== null) expect(main).toBe(t.claims[t.lie]);
      else expect(soundsLike(main)).toBe(Math.min(...t.claims.map(soundsLike)));
    }
  });
});

describe("Oo's beams", () => {
  it("go along all three and end on the lie, and give nothing away before that", () => {
    for (const lie of [0, 1, 2]) {
      const way = sweep(lie);
      expect(way.slice(0, 3)).toEqual([0, 1, 2]);
      expect(way.at(-1)).toBe(lie);
      expect(way).toHaveLength(sweep(null).length);
      for (let i = 1; i < way.length; i += 1) expect(way[i]).not.toBe(way[i - 1]);
    }
    expect(sweep(null)).toEqual(sweep(0));
  });
});

describe("the last lap", () => {
  it("asks everybody three things about themselves, no two alike, and it's theirs to say which is the lie", () => {
    expect(new Set(ABOUT_YOU.map((x) => x.text)).size).toBe(ABOUT_YOU.length);
    for (let n = PEOPLE.least; n <= PEOPLE.most; n += 1)
      for (const play of ["both", "own"] as const) {
        const laps = lapsFor(n, play).own;
        const turns = ownLaps(n, laps, seeded(n));
        expect(turns.map((t) => t.liar)).toEqual(Array.from({ length: n * laps }, (_, i) => i % n));
        // And three others to swap them for, which nobody else gets either.
        const all = turns.flatMap((t) => [...t.items, ...t.spare!].map((x) => x.text));
        expect(all).toHaveLength(n * laps * 6);
        expect(new Set(all).size).toBe(all.length);
        for (const t of turns) expect(t).toMatchObject({ own: true, lie: null, claims: [], dares: [] });
      }
    for (const x of ABOUT_YOU) expect(x.text.length, x.text).toBeLessThanOrEqual(34);
  });
});

describe("the points", () => {
  // The first fooled two and did the dare, the second nobody, the third one; then the last lap.
  const told = [
    { liar: 0, fell: [1, 2], dared: true },
    { liar: 1, fell: [] },
    { liar: 2, fell: [0] },
  ];

  it("go to whoever fools somebody, whoever isn't fooled, and whoever does the dare", () => {
    expect(scores(3, told)).toEqual([
      { points: 4, fooled: 2, caught: 1, fell: 1 },
      { points: 1, fooled: 0, caught: 1, fell: 1 },
      { points: 2, fooled: 1, caught: 1, fell: 1 },
    ]);
  });

  it("count double on the last lap", () => {
    const all = scores(3, [...told, { liar: 1, fell: [0, 2], twice: true }, { liar: 2, fell: [], twice: true }]);
    expect(all.map((s) => s.points)).toEqual([6, 7, 2]);
    expect(all[1]).toMatchObject({ fooled: 2, caught: 2 });
  });

  it("are worth double only where there was a script first", () => {
    const [read, own] = [dealTable(BUILT_IN, 2, 1, how(1)), ownLaps(2, 2, seeded(1))];
    expect([eachOf(read[0]!, read), eachOf(own[0]!, [...read, ...own]), eachOf(own[0]!, own)]).toEqual([1, 2, 1]);
  });

  it("say what there is to win while nobody sees them", () => {
    const of = (...points: number[]) => points.map((n) => ({ points: n, fooled: 0, caught: 0, fell: 0 }));
    expect(stakes(of(5, 3, 1), 0, 2)).toBe("ahead");
    expect(stakes(of(5, 3, 1), 1, 2)).toBe("within reach");
    expect(stakes(of(5, 3, 1), 2, 2)).toBeNull();
    expect(stakes(of(5, 5, 1), 0, 2)).toBe("within reach");
    expect(stakes(of(0, 0, 0), 0, 1)).toBeNull();
  });

  it("are told from the last place up to the first", () => {
    const of = (points: number, fooled: number) => ({ points, fooled, caught: 0, fell: 0 });
    const all = [of(4, 4), of(5, 2), of(5, 3), of(1, 0)];
    expect(ranked(all)).toEqual([2, 1, 0, 3]);
    expect(ranked(all).slice(0, 1)).toEqual(crowned(all));
  });

  it("give everybody as many turns at winning: each turn pays a point a head", () => {
    for (const t of told) expect(scores(3, [t]).reduce((n, s) => n + s.points, 0)).toBe(2 + (t.dared ? 1 : 0));
  });

  it("settle who gets the crown, and a tie goes to the better liar", () => {
    const of = (points: number, fooled: number, fell = 0) => ({ points, fooled, caught: 0, fell });
    expect(crowned(scores(3, told))).toEqual([0]);
    expect(crowned([of(5, 2), of(5, 3), of(4, 4)])).toEqual([1]);
    expect(crowned([of(5, 3), of(5, 3), of(4, 4)])).toEqual([0, 1]);
  });

  it("have a word for the biggest liar and whoever believes everything, if there's just one", () => {
    const of = (fooled: number, fell: number) => ({ points: 0, fooled, caught: 0, fell });
    expect(mentions([of(4, 0), of(1, 3), of(2, 1)])).toEqual({ liar: 0, trusting: 1 });
    expect(mentions([of(2, 2), of(2, 2), of(1, 1)])).toEqual({ liar: null, trusting: null });
    // With two of you, one's fooled number is the other's fell: the crown says it all.
    expect(mentions([of(3, 0), of(0, 3)])).toEqual({ liar: null, trusting: null });
  });
});

describe("what the table has heard", () => {
  it("is in My Sky from then on, without a word about being right or wrong", () => {
    const two = claims.slice(0, 2);
    const p = withHeard(EMPTY, two, "2026-12-24");
    for (const c of two) expect(p.met[c.id]).toEqual({ n: 0, ok: 0, last: "2026-12-24", jokes: { own: "2026-12-24" } });
    // So it isn't one that fooled you, and it comes around after everything new.
    expect(isRematch(p.met[two[0]!.id], "2027-02-01")).toBe(false);
    expect(inPlayOrder(claims.slice(0, 9), { met: p.met, rand: seeded(3) }).slice(-2).map((c) => c.id).sort()).toEqual(two.map((c) => c.id).sort());
    expect(p.points).toBe(EMPTY.points);
    expect(p.flights).toBe(EMPTY.flights);
    expect(p.streak).toEqual(EMPTY.streak);
  });

  it("doesn't change how a story met before went", () => {
    const c = claims[0]!;
    const before = { ...EMPTY, met: { [c.id]: { n: 3, ok: 0, last: "2026-12-01" } } };
    const told = withHeard(before, [c], "2026-12-24");
    expect(told.met[c.id]).toEqual({ n: 3, ok: 0, last: "2026-12-24", got: "2026-12-01", jokes: { own: "2026-12-24", back: FIRST_DAY } });
    // It got you when it got you, however often it's told, also once it's been kept and read back; until you answer it again.
    const again = readProgress(JSON.stringify(withHeard(told, [c], "2026-12-26")));
    expect(answeredOn(again.met[c.id]!)).toBe("2026-12-01");
    expect(isRematch(again.met[c.id], "2026-12-28")).toBe(true);
    expect(afterStop(again, c, false, "2026-12-28").met[c.id]).toMatchObject({ n: 4, ok: 0, last: "2026-12-28", jokes: { own: "2026-12-26", back: "2026-12-28" } });
    // One you had right, then heard, then had wrong: the last day it was right is the day you answered.
    const right = withHeard({ ...EMPTY, met: { [c.id]: { n: 1, ok: 1, last: "2026-12-02" } } }, [c], "2026-12-20");
    expect(afterStop(right, c, false, "2027-01-04").met[c.id]).toEqual({ n: 2, ok: 1, last: "2027-01-04", won: "2026-12-02", jokes: { own: "2026-12-20", back: "2027-01-04" } });
  });
});

describe("a story a table has told", () => {
  it("has its other punch line the next time it's told on a flight, whichever that one had before", () => {
    const c = claims[0]!;
    for (const n of [0, 1, 2, 3]) {
      const before = { ...EMPTY, met: n ? { [c.id]: { n, ok: n, last: "2026-12-01" } } : {} };
      const told = withHeard(before, [c], "2026-12-24");
      // That day, wherever it's shown, it has the one the table heard.
      expect(punched(c, told.met, "2026-12-24").punch, `${n}`).toBe(c.punch);
      expect(punched(c, told.met, "2027-01-20").punch, `${n}`).toBe(c.back);
      expect(readProgress(JSON.stringify(told)).met[c.id], `${n}`).toEqual(told.met[c.id]);
    }
  });
});

describe("the size of a line to read out loud", () => {
  it("is as large as its box allows, for every story in the deck", () => {
    // Between the number and the picture, on an iPhone SE and on the narrowest screen there is (one that's zoomed in).
    for (const [w, h, sizes] of [[166, 96, [19, 17.5, 16, 15, 14, 13, 12]], [146, 80, [19, 17.5, 16, 15, 14, 13, 12]]] as const)
      for (const c of claims) {
        const size = sizeIn(c.say, w, h, [...sizes]);
        expect(linesAt(c.say, w, size) * size * 1.31, `${c.id} at ${size}`).toBeLessThanOrEqual(h + 8);
      }
    expect(sizeIn("Short.", 200, 60, [18, 14])).toBe(18);
    // Long words leave room at the ends of their lines, which has to be counted too.
    expect(linesAt("McDonald’s Chicken McNuggets are made with pink slime.", 166, 19)).toBe(5);
    expect(sizeIn("McDonald’s Chicken McNuggets are made with pink slime.", 166, 92, [19, 17.5, 16, 15, 14])).toBeLessThan(19);
  });
});
