import { describe, expect, it } from "vitest";
import { asBend, hasBend } from "../src/lib/troolies/bend";
import { BUILT_IN, asSaid, flipped, jokeOf, storyOf, toldAgain, type Joke } from "../src/lib/troolies/deck";
import { asFib } from "../src/lib/troolies/fib";
import { asPost } from "../src/lib/troolies/fishy";
import { asHeard, comingUp, dailyFlight, dayAfter, daysBetween, jokesOf, known, monthOf, punched, rushClaims, seedOf, toldOn, type Met } from "../src/lib/troolies/flight";
import { rushAnswer, startRush } from "../src/lib/troolies/game";
import { EMPTY, afterRush, afterStop, readProgress, withHeard, type Progress } from "../src/lib/troolies/progress";
import { asTwisted } from "../src/lib/troolies/twisted";
import type { Claim, Story } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const find = (id: string) => storyOf(BUILT_IN, id);
const both = BUILT_IN.claims.filter((s) => s.flip?.punch);

describe("which joke a story ends on", () => {
  it("is its own for one somebody else's turn told you, where that wasn't kept", () => {
    expect(jokesOf({ n: 0, ok: 0, last: "2027-01-02" })).toEqual({ own: "2027-01-02" });
    expect(jokesOf({ n: 1, ok: 1, last: "2027-01-02" })).toEqual({ own: "2027-01-02" });
    expect(jokesOf(undefined)).toEqual({});
    const s = both[0]!;
    expect(punched(s, { [s.id]: { n: 0, ok: 0, last: "2027-01-02" } }, "2027-01-20").punch).toBe(s.back);
  });
  it("is noted as Pass the Lie told it, which for a few is their other telling's", () => {
    const day = "2027-01-20";
    const turns = BUILT_IN.claims.filter(hasBend).flatMap((s) => asBend(s) ?? []);
    const noted = turns.map((b) => Object.keys(withHeard(EMPTY, [{ ...b.of, punch: b.punch }], day).met[b.id]!.jokes!)[0]);
    expect(noted).toEqual(turns.map(jokeOf));
    expect(new Set(noted)).toEqual(new Set(["own", "turned"]));
  });
  it("is known, whichever way it's told", () => {
    for (const s of BUILT_IN.claims) {
      expect(jokeOf(s), s.id).toBe("own");
      for (const t of [s, asFib(s), asBend(s), asPost(s), asTwisted(s, 0)]) {
        if (!t) continue;
        // (A lie's sentence for a Fix the Fib is what's so, and may end the way the story does told as it really goes.)
        expect(["own", ...(s.flip!.punch ? ["turned"] : [])], s.id).toContain(jokeOf(t));
        expect(jokeOf(toldAgain<Story>(t)), s.id).toBe("back");
      }
      expect(jokeOf(flipped(s)), s.id).toBe(s.flip!.punch ? "turned" : "own");
      expect(jokeOf(toldAgain(flipped(s))), s.id).toBe("back");
    }
    // A Pop the Lie comes back with the joke its lie has as a card in a Rush.
    for (const t of BUILT_IN.trios) {
      const lie = t.says.findIndex((x) => x.lie);
      expect([jokeOf(t), jokeOf(toldAgain(t)), toldAgain(t).punch], t.id).toEqual(["own", "back", t.says[lie]!.quip]);
      expect([0, 1, 2].map((at) => jokeOf(asSaid(t, at)!)), t.id).toEqual([0, 1, 2].map((at) => (at === lie ? "back" : null)));
    }
    // A Time Warp, a Ballpark and a Chicken or Egg have two, and a Big One comes back as a second round.
    for (const s of [...BUILT_IN.warps, ...BUILT_IN.guesses, ...BUILT_IN.eggs]) expect([jokeOf(s), jokeOf(toldAgain<Story>(s)), toldAgain<Story>(s).punch], s.id).toEqual(["own", "back", s.back]);
    for (const s of BUILT_IN.bosses) expect(jokeOf(s), s.id).toBeNull();
  });

  it("is the one you haven't heard for longest", () => {
    const s = both[0]!;
    const at = (t: Story, jokes: Met["jokes"], day = "2027-03-01") => jokeOf(punched(t, { [s.id]: { n: 1, ok: 1, last: "2027-02-01", jokes } }, day));
    expect(jokeOf(punched(s, {}, "2027-03-01"))).toBe("own");
    expect(at(s, { own: "2027-01-02" })).toBe("back");
    // (Nor is its turned-around telling's own joke the first thing you hear when it comes back that way.)
    expect(at(flipped(s), { own: "2027-01-02" })).toBe("back");
    expect(at(flipped(s), { own: "2027-01-02", back: "2027-01-20" })).toBe("turned");
    expect(at(s, { own: "2027-01-02", back: "2027-01-20", turned: "2027-02-01" })).toBe("own");
    expect(at(s, { own: "2027-01-22", back: "2027-01-20" })).toBe("back");
    // Told that day already, it's what it was: on the landing, and looked at again.
    expect(at(s, { own: "2027-03-01", back: "2027-01-20" })).toBe("own");
    expect(at(s, { own: "2027-01-02", back: "2027-03-01" })).toBe("back");
    expect(jokeOf(asHeard(s, { n: 2, ok: 1, last: "2027-02-01", jokes: { own: "2027-01-02", back: "2027-02-01" } }))).toBe("back");
    expect(jokeOf(asHeard(s, { n: 3, ok: 1, last: "2027-02-01", jokes: { own: "2027-02-01", back: "2027-01-02" } }))).toBe("own");
  });

  it("is a Pop the Lie's other one, once you've popped it, unless you've just had that in a Rush", () => {
    const t = BUILT_IN.trios[0]!;
    const lie = asSaid(t, t.says.findIndex((x) => x.lie))!;
    const popped = afterStop(EMPTY, t, true, "2027-01-05");
    expect(jokeOf(punched(t, {}, "2027-01-05"))).toBe("own");
    expect(punched(t, popped.met, "2027-02-25").punch).toBe(lie.punch);
    expect(punched(t, afterStop(popped, lie, true, "2027-02-20").met, "2027-02-25").punch).toBe(t.punch);
  });

  it("is kept, by the day", () => {
    const p = afterStop(afterStop(EMPTY, both[0]!, true, "2027-01-05"), both[0]!, true, "2027-02-05");
    expect(p.met[both[0]!.id]!.jokes).toEqual({ own: "2027-01-05", back: "2027-02-05" });
    expect(readProgress(JSON.stringify(p)).met).toEqual(p.met);
    const bad = JSON.stringify({ met: { a: { n: 1, ok: 1, last: "2027-01-05", jokes: { own: "Friday", back: "2027-01-05", third: "2027-01-05" } }, b: { n: 1, ok: 1, last: "2027-01-05", jokes: 7 } } });
    expect(readProgress(bad).met).toEqual({ a: { n: 1, ok: 1, last: "2027-01-05", jokes: { back: "2027-01-05" } }, b: { n: 1, ok: 1, last: "2027-01-05" } });
  });

  it("is noted as it was told, on a card of a Rush too", () => {
    let p: Progress = EMPTY;
    let day = "2027-03-01";
    for (let i = 0; i < 9; i++, day = dayAfter(dayAfter(day))) {
      const dealt = rushClaims(BUILT_IN, { met: p.met, month: 3, day, rand: seeded(i + 1) }).filter((s) => !s.said).slice(0, 60);
      const run = dealt.reduce((r, s) => rushAnswer(r, s, s.troo).run, startRush());
      const next = afterRush(p, run, find, day);
      for (const s of dealt) {
        const told = Object.entries(next.met[s.id]!.jokes!).flatMap(([joke, on]) => (on === day ? [joke] : []));
        expect(told, `${s.id} on ${day}`).toEqual([jokeOf(s)]);
      }
      p = next;
    }
  });

  it("isn't one you've heard in the last two weeks, with a flight and a Rush every day for two months", { timeout: 60_000 }, () => {
    let p: Progress = EMPTY;
    let day = "2026-12-27";
    const heard = new Map<string, string>();
    let [cards, again] = [0, 0];
    for (let i = 0; i < 60; i++, day = dayAfter(day)) {
      const rand = seeded(seedOf(day));
      for (const s of known(dailyFlight(BUILT_IN, day, null, p.met), i)) {
        heard.set(punched(s, p.met, day).punch, day);
        p = afterStop(p, s, rand() < 0.7, day);
      }
      const how = { met: p.met, month: monthOf(day), rand, day, today: day, had: toldOn(BUILT_IN, p.met, day), soon: comingUp(BUILT_IN, dayAfter(day), p.met) };
      const dealt: Claim[] = rushClaims(BUILT_IN, how).slice(0, 25);
      for (const s of dealt) {
        const last = heard.get(s.punch);
        cards++;
        if (last && daysBetween(last, day) < 14) again++;
        heard.set(s.punch, day);
      }
      p = afterRush(p, dealt.reduce((r, s) => rushAnswer(r, s, rand() < 0.75 ? s.troo : !s.troo).run, startRush()), find, day);
    }
    // (Now and then one that fooled you comes back at once, whatever its joke.)
    expect(cards).toBe(1500);
    expect(again).toBeLessThan(15);
  });

  it("goes by when you were told a story where nothing else was kept", () => {
    const s = both[1]!;
    const next = (n: number): Joke | null => jokeOf(punched(s, { [s.id]: { n, ok: 1, last: "2027-01-05" } }, "2027-02-05"));
    expect([1, 2, 3, 4].map(next)).toEqual(["back", "own", "back", "own"]);
  });
});
