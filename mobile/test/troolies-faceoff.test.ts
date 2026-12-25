import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { DEALT, HEAD_START, LIGHTS, NUDGES, SAYS, STAKES, TIMES, across, claimNow, courtOf, dealFaceOff, endFor, gotIt, lateBy, newDuel, readingTime, saysTo, settle, stakeOf, whyTo, winnerOf, type Duel, type Side } from "../src/lib/troolies/faceoff";
import { comingUp } from "../src/lib/troolies/flight";
import { layoutFor, lineWidth, wordWidth } from "../src/lib/troolies/layout";
import { funOf, heardAtATable, withHeard } from "../src/lib/troolies/table";
import { EMPTY } from "../src/lib/troolies/progress";
import type { Claim } from "../src/lib/troolies/types";

const how = (seed: number, more = {}) => ({ met: {}, month: 1, rand: seeded(seed), ...more });
const deals = Array.from({ length: 200 }, (_, i) => dealFaceOff(BUILT_IN, how(i + 1)));
const claims = deals[0]!;
/** `side` slaps what's up, and is right about it or not. */
const slap = (duel: Duel, side: Side, right = true) => settle(duel, { side, troo: claimNow(duel)!.troo === right });

describe("a slap", () => {
  it("wins the light when it's right, and gives it away when it's wrong", () => {
    const one = slap(newDuel(claims), 1);
    expect(one.lights).toEqual([0, 1]);
    expect(one.bouts[0]).toMatchObject({ claim: claims[0], light: 1 });
    const two = slap(one, 1, false);
    expect(two.lights).toEqual([1, 1]);
    expect(gotIt(two.bouts[1]!)).toBe(false);
    expect(claimNow(two)).toBe(claims[2]);
  });

  it("never comes: then the light is nobody's, and it goes on", () => {
    const none = settle(newDuel(claims), null);
    expect(none.lights).toEqual([0, 0]);
    expect(none.bouts).toHaveLength(1);
    expect(none.bouts[0]).toMatchObject({ slap: null, light: null });
    expect(claimNow(none)).toBe(claims[1]);
  });
});

describe("a Face-Off", () => {
  it("is over at five lights, with nothing more to slap at", () => {
    let duel = newDuel(claims);
    for (let i = 0; i < LIGHTS; i++) {
      expect(winnerOf(duel)).toBeUndefined();
      duel = slap(duel, 0);
    }
    expect(winnerOf(duel)).toBe(0);
    expect(claimNow(duel)).toBeNull();
    expect(settle(duel, { side: 1, troo: true })).toBe(duel);
  });

  it("starts with a light for whoever lost the last one", () => {
    expect(newDuel(claims, 1).lights).toEqual([0, HEAD_START]);
    expect(newDuel(claims, 0).lights).toEqual([HEAD_START, 0]);
    expect(newDuel(claims).lights).toEqual([0, 0]);
  });

  it("ends when they run out of claims, with whoever has more lights, or level", () => {
    const three = claims.slice(0, 3);
    let duel = settle(settle(newDuel(three), null), null);
    expect(winnerOf(duel)).toBeUndefined();
    expect(winnerOf(settle(duel, null))).toBeNull();
    expect(endFor(0, settle(duel, null)).word).toBe("A DRAW");
    duel = slap(duel, 1);
    expect(winnerOf(duel)).toBe(1);
  });

  it("says what the next light could do", () => {
    const at = (near: number, far: number) => ({ lights: [near, far] as const });
    expect([stakeOf(at(4, 2), 0), stakeOf(at(4, 2), 1), stakeOf(at(4, 4), 0), stakeOf(at(3, 3), 1)]).toEqual(["win", "stop", "last", null]);
  });

  it("tells each side its own: who got it, who was slow, who gave it away and who got it for nothing", () => {
    const right = slap(newDuel(claims), 0).bouts[0]!;
    const wrong = slap(newDuel(claims), 0, false).bouts[0]!;
    const none = settle(newDuel(claims), null).bouts[0]!;
    expect([saysTo(0, right, 0), saysTo(1, right, 0), saysTo(0, wrong, 0), saysTo(1, wrong, 0), saysTo(1, none, 0)]).toEqual([SAYS.got[0], SAYS.slow[0], SAYS.oops[0], SAYS.gift[0], SAYS.nobody[0]]);
    expect(across(across(0))).toBe(0);
    const over = { claims, bouts: [], lights: [5, 4] as const };
    expect([endFor(0, over).word, endFor(1, over).word, endFor(1, { ...over, lights: [5, 0] }).word]).toEqual(["YOU WIN!", "SO CLOSE", "OUCH"]);
    expect(endFor(0, over).line).toContain("5 to 4");
  });

  it("gives time to read before anybody can slap, more for a longer one, and never too much", () => {
    expect(readingTime("x".repeat(40))).toBeLessThan(readingTime("x".repeat(70)));
    for (const s of deals.flat()) expect(readingTime(s.say)).toBeLessThanOrEqual(TIMES.most);
    expect(readingTime(claims[0]!.say)).toBeGreaterThan(1000);
    expect(TIMES.nudge).toBeGreaterThan(TIMES.most);
    expect(TIMES.tell).toBeGreaterThan(TIMES.nudge);
  });

  it("tells the other one by how much they were late", () => {
    expect([lateBy(3), lateBy(124), lateBy(840)]).toEqual(["0.01 seconds late", "0.12 seconds late", "0.84 seconds late"]);
  });

  it("says to each of them why the light is whose it is", () => {
    const lie = claims.findIndex((s) => !s.troo);
    const at = { ...newDuel([claims[lie]!, claims[lie]!]) };
    const right = settle(at, { side: 0, troo: false }).bouts[0]!;
    const wrong = settle(at, { side: 0, troo: true }).bouts[0]!;
    expect([whyTo(0, right, null), whyTo(1, right, null), whyTo(1, right, 190)]).toEqual(["You said LIE. Your light.", "They said LIE first.", "0.19 seconds late"]);
    // (Late or not, a light you get for nothing is what counts.)
    expect([whyTo(0, wrong, 190), whyTo(1, wrong, 190), whyTo(1, wrong, null)]).toEqual(["You said TROO. Their light.", "They said TROO. Your light.", "They said TROO. Your light."]);
    const none = settle(at, null).bouts[0]!;
    expect([whyTo(0, none, null), whyTo(1, none, null)]).toEqual(["Nobody slapped. Nobody’s light.", "Nobody slapped. Nobody’s light."]);
    for (const line of [whyTo(0, wrong, null), whyTo(1, wrong, null), whyTo(0, none, null)]) expect(lineWidth(line) * 13.5, line).toBeLessThan(284);
  });

  it("goes again as revenge for whoever lost, and to settle it when it was a draw", () => {
    const over = { claims, bouts: [], lights: [5, 2] as const };
    expect([endFor(0, over).again, endFor(1, over).again, endFor(0, { claims: [], bouts: [], lights: [2, 2] }).again]).toEqual(["AGAIN", "REVENGE", "SETTLE IT"]);
  });

  it("has a half for each of them, as big as the other's, with nothing in it on top of anything else", () => {
    for (const [w, h, top, bottom] of [[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 50, 34], [393, 852, 59, 34], [430, 932, 59, 34], [820, 1180, 24, 20]] as const) {
      const l = layoutFor({ w, h, top, bottom });
      const c = courtOf(l);
      expect(c.y[1] + c.h + c.net, `${w}x${h}`).toBe(c.y[0]);
      expect(c.y[0] + c.h).toBeLessThanOrEqual(h - Math.max(bottom, 14));
      expect(c.lights.y + c.lights.size).toBeLessThan(c.say.y);
      expect(c.say.y + c.say.h).toBeLessThan(c.h - c.pads.h);
      expect(c.say.h).toBeGreaterThan(105);
      expect(c.pad).toBeGreaterThan(130);
    }
  });

  it("fits every word it says on the smallest iPhone, on one line", () => {
    for (const s of Object.values(STAKES)) expect(wordWidth(s) * 19, s).toBeLessThan(276);
    for (const s of Object.values(SAYS).flat()) expect(wordWidth(s) * 22, s).toBeLessThan(240);
    for (const s of NUDGES) expect(lineWidth(s) * 14, s).toBeLessThan(270);
  });
});

describe("the claims two people slap at", () => {
  it("are enough to settle it, all different, short, and good for a laugh", () => {
    for (const d of deals) {
      expect(d).toHaveLength(DEALT);
      expect(new Set(d.map((s) => s.id)).size).toBe(DEALT);
      for (const s of d) {
        expect(s.say.length).toBeLessThanOrEqual(84);
        expect(funOf(s)).toBeGreaterThanOrEqual(3);
      }
    }
    // The funniest come first, as a rule.
    const mean = (at: number) => deals.reduce((n, d) => n + funOf(d[at]!), 0) / deals.length;
    expect(mean(0)).toBeGreaterThan(mean(DEALT - 1));
  });

  it("are troo about as often as not, never three of a kind in a row, and hardly ever two about the same thing", () => {
    const all = deals.flat();
    const troo = all.filter((s) => s.troo).length / all.length;
    expect(troo).toBeGreaterThan(0.4);
    expect(troo).toBeLessThan(0.6);
    let same = 0;
    for (const d of deals)
      d.forEach((s, i) => {
        if (i > 1) expect(s.troo === d[i - 1]!.troo && s.troo === d[i - 2]!.troo).toBe(false);
        if (i && s.topic === d[i - 1]!.topic) same++;
      });
    expect(same / all.length).toBeLessThan(0.05);
  });

  it("leave alone what a flight has coming up, and what they've had before", () => {
    const soon = comingUp(BUILT_IN, "2027-01-04");
    const next = new Set([...soon].filter(([, days]) => days < 7).map(([id]) => id));
    let p = EMPTY;
    const had = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const d = dealFaceOff(BUILT_IN, how(900 + i, { met: p.met, soon, today: "2027-01-04" }), heardAtATable(p.met));
      for (const s of d) {
        expect(next.has(s.id), s.id).toBe(false);
        expect(had.has(s.id), s.id).toBe(false);
        had.add(s.id);
      }
      p = withHeard(p, d, "2027-01-04");
    }
  });

  it("are told the other way around every other time, once the phone's owner has met them all", () => {
    const met = Object.fromEntries(BUILT_IN.claims.map((s) => [s.id, { n: 1, ok: 1, last: "2026-12-26" }]));
    const all = Array.from({ length: 60 }, (_, i) => dealFaceOff(BUILT_IN, how(i + 1, { met }))).flat();
    const turned = all.filter((s: Claim) => s.flipped).length / all.length;
    expect(turned).toBeGreaterThan(0.25);
    expect(turned).toBeLessThan(0.6);
  });
});
