import { describe, expect, it } from "vitest";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { inPlayOrder, inSeason, isRematch } from "../src/lib/troolies/flight";
import { lineWidth, sizeIn } from "../src/lib/troolies/layout";
import { LOOKS } from "../src/lib/troolies/looks";
import { EMPTY } from "../src/lib/troolies/progress";
import { ABOUT_YOU, Called, DARES, PEOPLE, VOICES, called, crowned, dealTable, funOf, hatsOn, lapsFor, lastLap, mentions, placeOf, scores, soundsLike, sweep, toldBy, withHeard, type Turn } from "../src/lib/troolies/table";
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

  it("gives everybody a turn, and two people two each", () => {
    expect([2, 3, 4, 8].map(lapsFor)).toEqual([2, 1, 1, 1]);
    for (let n = PEOPLE.least; n <= PEOPLE.most; n += 1) {
      const turns = dealTable(BUILT_IN, n, lapsFor(n), how(n));
      expect(turns).toHaveLength(n * lapsFor(n));
      expect(turns.map((t) => t.liar)).toEqual(turns.map((_, i) => i % n));
    }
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
    expect(new Set(turns.map((t) => t.dares[0])).size).toBe(turns.length);
    // Two to swap it for, one of them with a voice.
    for (const t of turns) {
      expect(new Set(t.dares).size).toBe(3);
      expect(t.dares.filter((d) => VOICES.includes(d))).toEqual([t.dares[1]]);
    }
    for (const all of [DARES, VOICES]) {
      expect(new Set(all).size).toBe(all.length);
      for (const d of all) expect(lineWidth(d) * 14, d).toBeLessThan(339);
    }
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
    expect(ABOUT_YOU.length).toBeGreaterThanOrEqual(PEOPLE.most * 3);
    for (let n = PEOPLE.least; n <= PEOPLE.most; n += 1) {
      const turns = lastLap(n, seeded(n));
      expect(turns.map((t) => t.liar)).toEqual(Array.from({ length: n }, (_, i) => i));
      const all = turns.flatMap((t) => t.items.map((x) => x.text));
      expect(all).toHaveLength(n * 3);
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
    for (const c of two) expect(p.met[c.id]).toEqual({ n: 0, ok: 0, last: "2026-12-24" });
    // So it isn't one that fooled you, and it comes round after everything new.
    expect(isRematch(p.met[two[0]!.id], "2027-02-01")).toBe(false);
    expect(inPlayOrder(claims.slice(0, 9), { met: p.met, rand: seeded(3) }).slice(-2).map((c) => c.id).sort()).toEqual(two.map((c) => c.id).sort());
    expect(p.points).toBe(EMPTY.points);
    expect(p.flights).toBe(EMPTY.flights);
    expect(p.streak).toEqual(EMPTY.streak);
  });

  it("doesn't change how a story met before went", () => {
    const c = claims[0]!;
    const before = { ...EMPTY, met: { [c.id]: { n: 3, ok: 0, last: "2026-12-01" } } };
    expect(withHeard(before, [c], "2026-12-24").met[c.id]).toMatchObject({ n: 3, ok: 0 });
  });
});

describe("the size of a line to read out loud", () => {
  it("is as large as its box allows, for every story in the deck", () => {
    // Between the number and the picture, on an iPhone SE and on the narrowest screen there is (one that's zoomed in).
    for (const [w, h, sizes] of [[166, 96, [19, 17.5, 16, 15, 14, 13, 12]], [146, 80, [19, 17.5, 16, 15, 14, 13, 12]]] as const)
      for (const c of claims) {
        const size = sizeIn(c.say, w, h, [...sizes]);
        expect(Math.ceil((lineWidth(c.say) * size) / (w * 0.92)) * size * 1.31, `${c.id} at ${size}`).toBeLessThanOrEqual(h + 8);
      }
    expect(sizeIn("Short.", 200, 60, [18, 14])).toBe(18);
  });
});
