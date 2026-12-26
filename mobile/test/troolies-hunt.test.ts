import { describe, expect, it } from "vitest";
import { BUILT_IN, jokeOf, storiesOf } from "../src/lib/troolies/deck";
import { seeded } from "../src/lib/stars";
import { SCORE } from "../src/lib/troolies/game";
import { afterHunt, lineUp, tooClose, type LineUp } from "../src/lib/troolies/hunt";
import { answerText, askText } from "../src/lib/troolies/share";
import { lookFor, newLooks } from "../src/lib/troolies/looks";
import { EMPTY, type Progress } from "../src/lib/troolies/progress";
import { heardAtATable, soundsLike } from "../src/lib/troolies/table";
import { TRICKS, TRICK_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Trick } from "../src/lib/troolies/types";

const DAY = "2027-03-10";
const how = (p: Progress = EMPTY, seed = 1, soon?: Map<string, number>) => ({ met: p.met, month: 3, rand: seeded(seed), soon });
/** Line-ups for a kind of lie, dealt with many different seeds. */
const many = (trick: Trick, p?: Progress) => Array.from({ length: 24 }, (_, i) => lineUp(BUILT_IN, trick, how(p, i + 1))!);

describe("the hunt", () => {
  it("stands one lie of the kind you're after next to two true ones, each about something else", () => {
    for (const trick of TRICK_IDS) {
      const places = new Set<number>();
      for (const { trio, after, beside } of many(trick)) {
        expect(after.trick).toBe(trick);
        expect(trio.trick).toBe(trick);
        expect(trio.says).toHaveLength(3);
        expect(trio.says.filter((s) => s.lie)).toHaveLength(1);
        places.add(trio.says.findIndex((s) => s.lie));
        // The answer's card is the lie's own: its story, its picture, its page.
        expect([trio.id, trio.punch, trio.story, trio.source, trio.emoji]).toEqual([after.id, after.punch, after.story, after.source, after.emoji]);
        if (after.kind === "trio") {
          expect(trio).toBe(after);
          expect([beside, trio.sign]).toEqual([[], undefined]);
          continue;
        }
        const [one, two] = beside as [Claim, Claim];
        expect(after.troo).toBe(false);
        expect([one.troo, two.troo, one.id === two.id, one.topic === two.topic]).toEqual([true, true, false, false]);
        expect([one.id, two.id]).not.toContain(after.id);
        expect(trio.says.map((s) => s.text).sort()).toEqual([after.say, one.say, two.say].sort());
        expect(trio.says.filter((s) => !s.lie).every((s) => s.note)).toBe(true);
        // What pictures the question doesn't say which it is, and neither does it for a friend it's sent to.
        expect(trio.sign).toBe(TRICKS[trick].sign);
        expect([after.emoji, one.emoji, two.emoji], after.id).not.toContain(trio.sign);
        expect(askText(trio)).toMatch(/^\S+ Find the [^.:]+\. Two of these are true and one’s a lie\. Which one\?\n1\. /);
        expect(askText(trio).startsWith(trio.sign!)).toBe(true);
        expect(answerText(trio).startsWith(after.emoji)).toBe(true);
        expect(trio.title).toBe(trick === "old" ? "Find the old news." : `Find the ${TRICKS[trick].one}.`);
      }
      expect(places.size, trick).toBe(3);
    }
  });
  it("goes after myths the deck tells as the truth, too", () => {
    const myth = BUILT_IN.claims.find((s) => s.flip?.trick === "half")!;
    const met = Object.fromEntries(storiesOf(BUILT_IN).filter((s) => s.id !== myth.id && "trick" in s && s.trick === "half").map((s) => [s.id, { n: 1, ok: 1, last: DAY }]));
    const others = Object.fromEntries(BUILT_IN.claims.filter((s) => s.flip?.trick === "half" && s !== myth).map((s) => [s.id, { n: 1, ok: 1, last: DAY }]));
    const line = lineUp(BUILT_IN, "half", how({ ...EMPTY, met: { ...met, ...others } }))!;
    expect([line.after.id, line.trio.says.find((s) => s.lie)!.text]).toEqual([myth.id, myth.flip!.say]);
    const p = afterHunt(EMPTY, line, true, DAY);
    expect([p.tricks.half, p.met[myth.id]]).toEqual([[1, 0], { n: 1, ok: 1, last: DAY, jokes: { [jokeOf(line.after)!]: DAY } }]);
  });
  it("never stands a true story about a fake next to the fake you're after", () => {
    for (const trick of ["ai", "swapped", "madeup"] as const) for (const { beside } of many(trick)) for (const s of beside) expect(s.say).not.toMatch(/\bfake|made with AI|exist/i);
    // One that's of the kind itself, in a way, would make a good answer a wrong one.
    const close = { swapped: ["lincoln-borrowed-body"], ai: ["ai-singer-number-one-2026", "frog-police-officer"], joke: ["gravity-radio-prank", "kfc-chicken-toothpaste"], madeup: ["haagen-dazs-denmark"], old: ["copper-complaint"] } as const;
    for (const [trick, ids] of Object.entries(close) as [Trick, readonly string[]][]) {
      for (const id of ids) expect(tooClose(BUILT_IN.claims.find((s) => s.id === id)!, trick), id).toBe(true);
      for (const { beside } of many(trick)) for (const s of beside) expect(tooClose(s, trick), `${trick}: ${s.id}`).toBe(false);
      // And there are enough left to stand in.
      expect(BUILT_IN.claims.filter((s) => s.troo && s.say.length <= 84 && !tooClose(s, trick)).length, trick).toBeGreaterThan(50);
    }
  });
  it("picks true ones that could pass for it", () => {
    const claims = (trick: Trick) => many(trick).filter((x) => x.trio.sign);
    for (const { beside } of claims("quote")) for (const s of beside) expect(s.say).toContain("“");
    for (const { beside } of claims("numbers")) for (const s of beside) expect(s.say).toMatch(/\d/);
    // About as likely as it, as far as there are any: the lie is neither always the oddest of the three nor always the dullest.
    const all = TRICK_IDS.flatMap(claims);
    const share = (test: (x: LineUp) => boolean) => all.filter(test).length / all.length;
    expect(share(({ after, beside }) => beside.every((s) => soundsLike(s) < soundsLike(after as Claim)))).toBeLessThan(0.6);
    expect(share(({ after, beside }) => beside.every((s) => soundsLike(s) > soundsLike(after as Claim)))).toBeLessThan(0.6);
  });
  it("leaves the next days' flights alone, and finds nothing once there's nothing left to find", () => {
    const scams = storiesOf(BUILT_IN).filter((s) => (s.kind === "claim" || s.kind === "trio") && s.trick === "scam");
    const soon = new Map(scams.slice(1).map((s) => [s.id, 2]));
    expect(lineUp(BUILT_IN, "scam", how(EMPTY, 1, soon))?.after.id).toBe(scams[0]!.id);
    expect(lineUp(BUILT_IN, "scam", how(EMPTY, 1, new Map(scams.map((s) => [s.id, 2]))))).toBeNull();
    const first = lineUp(BUILT_IN, "ai", how())!;
    const taken = new Map(first.beside.map((s) => [s.id, 1]));
    for (const s of lineUp(BUILT_IN, "ai", how(EMPTY, 1, taken))!.beside) expect(taken.has(s.id)).toBe(false);
  });
  it("counts what you caught toward the look, one at a time, until it's yours", () => {
    let p: Progress = EMPTY;
    const { goal, id } = lookFor("ai");
    for (let i = 0; i < goal; i++) {
      const line = lineUp(BUILT_IN, "ai", how(p, i + 1))!;
      expect(p.met[line.after.id]).toBeUndefined();
      expect(line.beside.some((s) => p.met[s.id])).toBe(false);
      const next = afterHunt(p, line, true, DAY);
      expect(next.tricks.ai).toEqual([i + 1, 0]);
      expect(next.points).toBe(p.points + SCORE.trio);
      const joke = jokeOf(line.after);
      expect(next.met[line.after.id]).toEqual({ n: 1, ok: 1, last: DAY, ...(joke ? { jokes: { [joke]: DAY } } : {}) });
      // The two beside it have been told, which was never yours to answer: a table doesn't deal them again.
      for (const s of line.beside) expect(next.met[s.id]).toEqual({ n: 0, ok: 0, last: DAY, jokes: { own: DAY } });
      for (const s of line.beside) expect(heardAtATable(next.met).has(s.id)).toBe(true);
      expect(newLooks(p, next)).toEqual(i + 1 === goal ? [id] : []);
      // It isn't a flight: nothing else moves.
      expect([next.flights, next.streak, next.open, next.best]).toEqual([0, EMPTY.streak, {}, EMPTY.best]);
      p = next;
    }
    const line = lineUp(BUILT_IN, "madeup", how(p, 9))!;
    const missed = afterHunt(p, line, false, DAY);
    expect(missed.tricks.madeup).toEqual([0, 1]);
    expect(missed.points).toBe(p.points);
  });
});
