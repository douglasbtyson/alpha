import { describe, expect, it } from "vitest";
import { BUILT_IN, asSaid, idOf, storyOf, tellingOf, toldAs } from "../src/lib/troolies/deck";
import { comingUp, dayAfter, freeFlight, heardOn, inSeason, isRematch, rushClaims, toldOn, type Met } from "../src/lib/troolies/flight";
import { rushAnswer, startRush, wildest } from "../src/lib/troolies/game";
import { EMPTY, afterRush, afterStop, readProgress, type Progress } from "../src/lib/troolies/progress";
import { answerText, rushText } from "../src/lib/troolies/share";
import type { Claim } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const find = (id: string) => storyOf(BUILT_IN, id);
const cards = BUILT_IN.trios.flatMap((t) => t.says.map((_s, at) => asSaid(t, at)!));
/** One of a Pop the Lie's statements, wherever it is in a Rush. */
const said = (list: readonly Claim[]) => list.filter((s) => s.said);

describe("a Pop the Lie's statements as cards of their own", () => {
  it("are all there, each with a joke, a picture and an answer", () => {
    expect(cards).toHaveLength(BUILT_IN.trios.length * 3);
    expect(cards.every((s) => s.kind === "claim" && s.punch && s.say)).toBe(true);
    for (const t of BUILT_IN.trios) {
      const three = t.says.map((_s, at) => asSaid(t, at)!);
      expect(three.map((s) => s.troo), t.id).toEqual(t.says.map((x) => !x.lie));
      // Only a lie has a trick to it, and is one Oo made up.
      expect(three.filter((s) => s.trick).map((s) => s.troo), t.id).toEqual([false]);
      expect(three.filter((s) => s.ours).length, t.id).toBe(t.ours ? 1 : 0);
      // Three cards of one story, and three pictures: each of what it says.
      expect(new Set(three.map((s) => s.emoji)).size, t.id).toBe(3);
    }
    const pictures = (t: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(t)].length;
    expect(cards.filter((s) => pictures(s.emoji) !== 1 || !/\p{Extended_Pictographic}/u.test(s.emoji) || /\p{Regional_Indicator}/u.test(s.emoji)).map((s) => s.say)).toEqual([]);
  });

  it("make sense without the title and the other two", () => {
    // ("It’s the only planet with rings" is nothing by itself.)
    expect(cards.filter((s) => /^(It|Its|It’s|He|His|He’s|She|Her|They|Their|One (winning|of the|set)|The (villain|crew|commander|bride|thief|last ones))\b/.test(s.say)).map((s) => s.say)).toEqual([]);
    expect(new Set(cards.map((s) => s.say)).size).toBe(cards.length);
  });

  it("end on a joke nothing else in the game ends on", () => {
    const others = [
      ...BUILT_IN.claims.flatMap((s) => [s.punch, s.back, s.flip?.punch, s.fib?.punch, s.bend?.punch]),
      ...BUILT_IN.bosses.flatMap((s) => [s.punch, s.again?.punch, s.tale?.punch]),
      ...[...BUILT_IN.trios, ...BUILT_IN.warps, ...BUILT_IN.guesses, ...BUILT_IN.eggs].map((s) => s.punch),
    ];
    expect(cards.filter((s) => others.includes(s.punch)).map((s) => s.punch)).toEqual([]);
    expect(new Set(cards.map((s) => s.punch)).size).toBe(cards.length);
    expect(cards.filter((s) => !/[.!?”]$/.test(s.punch)).map((s) => s.punch)).toEqual([]);
  });

  it("are kept by the Pop the Lie's name, and found again", () => {
    for (const s of cards) {
      expect(tellingOf(s)).toBe(`${s.id}=${s.said!.at}`);
      expect(idOf(tellingOf(s))).toBe(s.id);
      expect(toldAs(tellingOf(s), find)).toEqual(s);
    }
    const t = BUILT_IN.trios[0]!;
    expect(tellingOf(t)).toBe(t.id);
    expect(toldAs(t.id, find)).toBe(t);
    expect(toldAs(`${t.id}=3`, find)).toBe(t);
    // One from the week's news has no jokes for them, and so no cards.
    expect(asSaid({ ...t, says: t.says.map(({ text, lie, note }) => ({ text, lie, note })) }, 0)).toBeNull();
  });
});

describe("a Rush with them in it", () => {
  const day = "2027-04-10";
  const trios = BUILT_IN.trios.filter((s) => inSeason(s, 4));
  const popped = (n: number, last: string, ok = 1): Record<string, Met> => Object.fromEntries(trios.slice(0, n).map((s) => [s.id, { n: 1, ok, last }]));
  const rush = (met: Record<string, Met>, on = day, seed = 7) => rushClaims(BUILT_IN, { met, month: 4, day: on, rand: seeded(seed) });

  it("has one of each you've popped, and none of one you haven't", () => {
    expect(said(rush({}))).toEqual([]);
    const met = popped(12, "2027-03-20");
    const list = rush(met);
    expect(said(list).map((s) => s.id).sort()).toEqual(Object.keys(met).sort());
    // They're stories you know, like the rest of those: three in four, and never four of one answer in a row.
    // (Give or take one that's moved so there's no long run of one answer.)
    const known = list.slice(0, 12).filter((s) => s.said).length;
    expect(known).toBeGreaterThan(7);
    expect(known).toBeLessThan(11);
    expect(list.slice(0, 40).some((_s, i, all) => i >= 3 && [1, 2, 3].every((k) => all[i - k]!.troo === all[i]!.troo))).toBe(false);
    // Somebody who has only been told of one hasn't had it.
    expect(said(rush({ [trios[0]!.id]: { n: 0, ok: 0, last: "2027-03-20" } }))).toEqual([]);
    // Nor is there one of a Pop the Lie that's on one of the next flights.
    const soon = comingUp(BUILT_IN, "2027-01-20");
    const all = Object.fromEntries(BUILT_IN.trios.map((s) => [s.id, { n: 1, ok: 1, last: "2026-12-30" }]));
    const now = said(rushClaims(BUILT_IN, { met: all, month: 1, day: "2027-01-20", soon, rand: seeded(3) }));
    expect(now.length).toBeGreaterThan(30);
    expect(now.filter((s) => (soon.get(s.id) ?? 99) < 7)).toEqual([]);
  });

  it("has another of the three each time, and leaves how the stop went alone", () => {
    const was = { ...popped(6, "2027-03-20"), ...Object.fromEntries(trios.slice(3, 6).map((s) => [s.id, { n: 1, ok: 0, last: "2027-03-20" }])) };
    let p: Progress = { ...EMPTY, met: was };
    const heard: Record<string, number[]> = {};
    let on = day;
    for (let i = 0; i < 3; i++, on = dayAfter(on)) {
      const three = said(rush(p.met, on, i + 1));
      expect(three, on).toHaveLength(6);
      let run = startRush();
      for (const s of three) {
        (heard[s.id] ??= []).push(s.said!.at);
        run = rushAnswer(run, s, i % 2 ? s.troo : !s.troo).run;
      }
      p = afterRush(p, run, find, on);
    }
    for (const [id, at] of Object.entries(heard)) expect([...at].sort(), id).toEqual([0, 1, 2]);
    for (const [id, m] of Object.entries(was)) {
      const now = p.met[id]!;
      expect({ n: now.n, ok: now.ok, last: now.last }, id).toEqual(m);
      expect(now.said, id).toEqual({ n: 3, last: "2027-04-12" });
      expect(heardOn(now), id).toBe("2027-04-12");
      expect(isRematch(now, "2027-04-13"), id).toBe(m.ok === 0);
    }
    // It's kept, and the stop keeps it when it comes around.
    expect(readProgress(JSON.stringify(p)).met).toEqual(p.met);
    const t = trios[0]!;
    expect(afterStop(p, t, true, "2027-04-20").met[t.id]).toMatchObject({ n: 2, ok: 2, last: "2027-04-20", said: { n: 3, last: "2027-04-12" } });
  });

  it("rests its lie for two weeks when the stop has just ended on that joke", () => {
    const t = trios[0]!;
    const got = [0, 1, 2].map((n) => {
      // The stop came back a week ago; the other nine were a day later.
      const met = { ...popped(10, "2027-04-04"), [t.id]: { n: 2, ok: 2, last: "2027-04-03", jokes: { own: "2027-02-01", back: "2027-04-03" }, said: { n, last: "2027-03-01" } } };
      const list = rush(met);
      const at = list.findIndex((s) => s.id === t.id);
      return { troo: list[at]!.troo, early: at < 4 };
    });
    expect(got.map((g) => g.troo).sort()).toEqual([false, true, true]);
    for (const g of got) expect(g.early).toBe(g.troo);
  });

  it("rests one whose three jokes you've had for two weeks, and has none twice on one day", () => {
    const met: Record<string, Met> = { ...popped(10, "2027-03-01"), [trios[0]!.id]: { n: 1, ok: 1, last: "2027-03-01", said: { n: 3, last: "2027-04-02" } }, [trios[1]!.id]: { n: 1, ok: 1, last: "2027-03-01", said: { n: 2, last: "2027-04-02" } }, [trios[2]!.id]: { n: 1, ok: 1, last: "2027-03-01", said: { n: 1, last: day } } };
    const at = (id: string, on = day) => rush(met, on).findIndex((s) => s.id === id);
    // (The other seven go first, then the one with a joke left; and the one from earlier today is behind everything there is.)
    expect(at(trios[1]!.id)).toBeLessThan(14);
    expect(at(trios[0]!.id)).toBeGreaterThan(at(trios[1]!.id));
    expect(at(trios[2]!.id)).toBe(rush(met).length - 1);
    expect(at(trios[0]!.id, "2027-04-16")).toBeLessThan(16);
    // Nothing else that day has it, either: the stop would be the same story.
    expect(toldOn(BUILT_IN, met, day)).toContain(trios[2]!.id);
    const all = Object.fromEntries(BUILT_IN.trios.map((s) => [s.id, { n: 1, ok: 1, last: "2027-01-01", ...(s.id === trios[2]!.id ? { said: { n: 1, last: day } } : {}) }]));
    for (let seed = 1; seed < 30; seed++) expect(freeFlight(BUILT_IN, { met: all, month: 4, today: day, had: toldOn(BUILT_IN, all, day), rand: seeded(seed) }).map((s) => s.id)).not.toContain(trios[2]!.id);
  });

  it("starts with one whose lie got past you, once, and not Rush after Rush", () => {
    const claims = Object.fromEntries(BUILT_IN.claims.slice(0, 60).map((s) => [s.id, { n: 1, ok: 1, last: "2027-03-10" }]));
    const fooled = (said?: Met["said"]): Record<string, Met> => ({ ...claims, ...Object.fromEntries(trios.slice(0, 9).map((s) => [s.id, { n: 1, ok: 0, last: "2027-03-20", ...(said ? { said } : {}) }])) });
    const early = (met: Record<string, Met>) => said(rush(met).slice(0, 12)).length;
    expect(early(fooled())).toBeGreaterThan(7);
    // (However its stop went, it's a story like the others then: those from longer ago come first.)
    expect(early(fooled({ n: 1, last: "2027-04-07" }))).toBe(0);
    expect(early(fooled({ n: 3, last: "2027-04-07" }))).toBe(0);
  });

  it("doesn't have two about the same thing near each other", () => {
    const met = Object.fromEntries([...trios, ...BUILT_IN.claims].map((s) => [s.id, { n: 1, ok: 1, last: "2027-03-01" }]));
    for (let seed = 1; seed < 12; seed++) {
      const ids = rush(met, day, seed).map((s) => s.id);
      for (const [one, other] of [["ai-vending-machine", "ai-blue-blazer"]] as const) {
        const [a, b] = [ids.indexOf(one), ids.indexOf(other)].sort((x, y) => x - y) as [number, number];
        expect(a, String(seed)).toBeGreaterThanOrEqual(0);
        expect(b, String(seed)).toBeGreaterThan(ids.length - 8);
      }
    }
  });

  it("counts a lie caught or missed, and can go to a friend as it was said", () => {
    const at = trios[0]!.says.findIndex((x) => x.lie);
    const lie = asSaid(trios[0]!, at)!;
    expect(afterStop(EMPTY, lie, true, day).tricks).toEqual({ [lie.trick!]: [1, 0] });
    expect(afterStop(EMPTY, lie, false, day).tricks).toEqual({ [lie.trick!]: [0, 1] });
    expect(afterStop(EMPTY, asSaid(trios[0]!, (at + 1) % 3)!, false, day).tricks).toEqual({});
    const legs = asSaid(BUILT_IN.trios.find((s) => s.id === "look-closer")!, 0)!;
    expect(rushText(12, wildest([legs], 1)[0]!)).toContain("Troo or lie?\n“C-3PO had one silver leg in the original “Star Wars.””".replace("“Star Wars.””", "‘Star Wars.’”"));
    expect(answerText(legs)).toMatch(/^🦿 It’s TROO\. It’s the one thing he never complained about\. His right one, from the knee down\.\n/);
  });
});
