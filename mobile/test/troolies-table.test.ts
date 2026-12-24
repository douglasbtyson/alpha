import { describe, expect, it } from "vitest";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { inSeason } from "../src/lib/troolies/flight";
import { lineWidth, sizeIn } from "../src/lib/troolies/layout";
import { LOOKS } from "../src/lib/troolies/looks";
import { EMPTY } from "../src/lib/troolies/progress";
import { DIRECTIONS, PEOPLE, called, crowns, dealTable, hatsOn, lapsFor, standings, withHeard } from "../src/lib/troolies/table";
import { seeded } from "../src/lib/stars";

const claims = BUILT_IN.claims;
const how = (seed: number, over: Partial<Parameters<typeof dealTable>[3]> = {}) => ({ met: {}, month: 6, rand: seeded(seed), ...over });
const ids = (turns: ReturnType<typeof dealTable>) => turns.flatMap((t) => t.claims.map((c) => c.id));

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
    expect(hatsOn("2026-12-24")[0]!.name).toBe("Santa");
    expect(hatsOn("2026-12-31")[0]!.name).toBe("Party Hat");
    expect(hatsOn("2027-06-02").some((h) => h.name === "Santa")).toBe(false);
  });

  it("go by a name that reads right in a sentence", () => {
    const [santa, pilot] = hatsOn("2026-12-24");
    expect(called(santa!)).toBe("Santa");
    expect(called(pilot!)).toBe("the Pilot");
  });
});

describe("dealing", () => {
  it("gives everybody a turn, and fewer people more of them", () => {
    expect([2, 3, 4, 8].map(lapsFor)).toEqual([3, 2, 1, 1]);
    for (let n = PEOPLE.least; n <= PEOPLE.most; n += 1) {
      const turns = dealTable(BUILT_IN, n, lapsFor(n), how(n));
      expect(turns).toHaveLength(n * lapsFor(n));
      expect(turns.map((t) => t.liar)).toEqual(turns.map((_, i) => i % n));
    }
  });

  it("puts one lie among two true ones about the same thing, and never repeats one", () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const turns = dealTable(BUILT_IN, 8, 1, how(seed));
      for (const t of turns) {
        expect(t.story.says).toHaveLength(3);
        expect(t.story.says.filter((s) => s.lie)).toHaveLength(1);
        expect(t.claims.filter((c) => !c.troo)).toHaveLength(1);
        expect(new Set(t.claims.map((c) => c.topic)).size).toBe(1);
        for (const s of t.story.says) {
          const c = claims.find((x) => x.say === s.text)!;
          expect(Boolean(s.lie)).toBe(!c.troo);
        }
      }
      expect(new Set(ids(turns)).size).toBe(24);
      for (let i = 1; i < turns.length; i += 1) expect(turns[i]!.claims[0]!.topic).not.toBe(turns[i - 1]!.claims[0]!.topic);
    }
  });

  it("doesn't always put the lie in the same place", () => {
    const at = [0, 0, 0];
    for (let seed = 1; seed <= 60; seed += 1) for (const t of dealTable(BUILT_IN, 4, 1, how(seed))) at[t.story.says.findIndex((s) => s.lie)]! += 1;
    for (const n of at) expect(n).toBeGreaterThan(50);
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

  it("asks for each to be read its own way, on one line of a small phone", () => {
    const turns = dealTable(BUILT_IN, 8, 1, how(9));
    expect(new Set(turns.map((t) => t.how)).size).toBe(turns.length);
    expect(new Set(DIRECTIONS).size).toBe(DIRECTIONS.length);
    for (const d of DIRECTIONS) expect(lineWidth(d) * 14.5).toBeLessThan(335);
  });
});

describe("who fooled whom", () => {
  // The first fooled two, the second nobody, the third one.
  const told = [
    { liar: 0, fell: [1, 2] },
    { liar: 1, fell: [] },
    { liar: 2, fell: [0] },
  ];

  it("is counted both ways", () => {
    expect(standings(3, told)).toEqual([
      { fooled: 2, fell: 1 },
      { fooled: 0, fell: 1 },
      { fooled: 1, fell: 1 },
    ]);
  });

  it("crowns whoever fooled the most, and shares a crown", () => {
    expect(crowns(3, told).liars).toEqual([0]);
    expect(crowns(2, [{ liar: 0, fell: [1] }, { liar: 1, fell: [0] }]).liars).toEqual([0, 1]);
    expect(crowns(3, [{ liar: 0, fell: [1] }, { liar: 1, fell: [0, 2] }, { liar: 2, fell: [0] }]).sharp).toEqual([1, 2]);
  });

  it("crowns nobody when nobody was fooled", () => {
    expect(crowns(2, [{ liar: 0, fell: [] }, { liar: 1, fell: [] }]).liars).toEqual([]);
  });
});

describe("what the table has heard", () => {
  it("is in My Sky from then on, without a word about being right or wrong", () => {
    const two = claims.slice(0, 2);
    const p = withHeard(EMPTY, two, "2026-12-24");
    for (const c of two) expect(p.met[c.id]).toMatchObject({ n: 1 });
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
    // The smallest box there is: an iPhone SE's, with eight people at the table.
    for (const c of claims) {
      const size = sizeIn(c.say, 339 - 34 - 50, 80 - 12, [16, 15, 14]);
      expect(Math.ceil((lineWidth(c.say) * size) / ((339 - 84) * 0.92)) * size * 1.31, c.id).toBeLessThanOrEqual(80);
    }
    expect(sizeIn("Short.", 200, 60, [18, 14])).toBe(18);
  });
});
