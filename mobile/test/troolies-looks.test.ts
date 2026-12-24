import { describe, expect, it } from "vitest";
import { startRun, type Mark, type Run } from "../src/lib/troolies/game";
import { FEAT_LOOKS, LOOKS, TRICK_LOOKS, fitted, inItsDays, isLook, lookFor, lookOf, lookProgress, newLooks, seasonLook, toEarn, withLooks, wornOn } from "../src/lib/troolies/looks";
import { EMPTY, afterFlight, afterRush, afterStop, readProgress, type Progress } from "../src/lib/troolies/progress";
import { BUILT_IN, storiesOf } from "../src/lib/troolies/deck";
import { TRICK_IDS } from "../src/lib/troolies/tricks";
import type { Claim, Story, Trick } from "../src/lib/troolies/types";

const src = { name: "S", url: "https://s.example/a" };
const lie = (id: string, trick: Trick): Claim => ({ kind: "claim", id, emoji: "🦈", topic: "nature", punch: "P.", story: "S.", source: src, say: "Say.", troo: false, trick, level: 1 });
const troo = (id: string): Claim => ({ kind: "claim", id, emoji: "🦈", topic: "nature", punch: "P.", story: "S.", source: src, say: "Say.", troo: true, level: 1 });
/** A day out of any season. */
const DAY = "2027-03-10";
/** `n` lies of a trick, caught. */
const caught = (p: Progress, trick: Trick, n: number, from = 0) => Array.from({ length: n }, (_, i) => lie(`${trick}${from + i}`, trick)).reduce((q, s) => afterStop(q, s, true, DAY), p);
const run = (over: Partial<Run> = {}, marks: Partial<Mark>[] = [{}]): Run => {
  const stops = marks.map((_, i) => troo(`s${i}`));
  return { ...startRun("daily", DAY, stops), at: stops.length, marks: marks.map((m, i) => ({ id: `s${i}`, kind: "claim", ok: true, points: 100, ...m }) as Mark), ...over };
};

describe("Oo's looks", () => {
  it("has one for each trick, and every one says what it is and what it takes", () => {
    expect(TRICK_LOOKS.map((k) => k.trick)).toEqual(TRICK_IDS);
    expect(new Set(LOOKS.map((k) => k.id)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map((k) => k.name)).size).toBe(LOOKS.length);
    for (const k of LOOKS) {
      expect(k.name.length, k.id).toBeLessThanOrEqual(18);
      expect(k.line.length, k.id).toBeLessThanOrEqual(36);
      expect(Boolean(k.trick) !== Boolean(k.how), k.id).toBe(true);
      expect(lookOf(k.id)).toBe(k);
    }
    for (const t of TRICK_IDS) expect(lookFor(t).trick).toBe(t);
    expect(isLook("crown")).toBe(true);
    for (const no of ["none", "", null, undefined, 3, {}]) expect(isLook(no)).toBe(false);
  });
  it("can all be earned from the stories there are, with plenty to spare", () => {
    const stories: Story[] = storiesOf(BUILT_IN);
    for (const k of TRICK_LOOKS) {
      const there = stories.filter((s) => (s.kind === "claim" || s.kind === "trio") && s.trick === k.trick).length;
      expect(there, k.id).toBeGreaterThanOrEqual(k.goal + 1);
    }
  });
  it("gives a trick's look once enough of it has been caught, and puts it on", () => {
    const goal = lookFor("ai").goal;
    const almost = caught(EMPTY, "ai", goal - 1);
    expect(almost.looks).toEqual([]);
    expect(wornOn(almost, DAY)).toBeNull();
    // One that got through doesn't count.
    expect(afterStop(almost, lie("fooled", "ai"), false, DAY).looks).toEqual([]);
    const there = caught(almost, "ai", 1, goal);
    expect(there.looks).toEqual(["third"]);
    expect(wornOn(there, DAY)).toBe("third");
    expect(newLooks(almost, there)).toEqual(["third"]);
    // It isn't earned twice, and what was chosen since stays on.
    const chosen: Progress = { ...there, wear: "none" };
    const more = caught(chosen, "ai", 3, 50);
    expect(more.looks).toEqual(["third"]);
    expect(wornOn(more, DAY)).toBeNull();
    expect(newLooks(there, more)).toEqual([]);
  });
  it("gives the detective's hat with the last of the ten tricks, both at once", () => {
    let p = EMPTY;
    for (const k of TRICK_LOOKS.slice(0, -1)) p = caught(p, k.trick!, k.goal);
    expect(p.looks).toHaveLength(9);
    expect(p.looks).not.toContain("sleuth");
    const last = TRICK_LOOKS[9]!;
    const almost = caught(p, last.trick!, last.goal - 1);
    const all = caught(almost, last.trick!, 1, 40);
    expect(newLooks(almost, all)).toEqual([last.id, "sleuth"]);
    expect(wornOn(all, DAY)).toBe("sleuth");
  });
  it("gives the others for landing, a perfect flight, an exact year, a hot Rush, a week in a row and a hundred stories", () => {
    const first = afterFlight(EMPTY, run({}, [{}, { ok: false }]));
    expect(first.looks).toEqual(["cap"]);
    expect(first.perfects).toBe(0);
    const perfect = afterFlight(first, run({ mode: "free" }));
    expect(newLooks(first, perfect)).toEqual(["crown"]);
    // The exact year counts the moment it's hit, not on landing.
    const when: Story = { ...troo("w"), kind: "warp", year: 1999, from: 1950, to: 2026 } as never;
    expect(afterStop(first, when, true, DAY, 1).looks).toEqual(["cap"]);
    expect(afterStop(first, troo("w2"), true, DAY).exacts).toBe(0);
    const exact = afterStop(first, when, true, DAY, 0);
    expect(exact.exacts).toBe(1);
    expect(newLooks(first, exact)).toEqual(["monocle"]);
    expect(afterFlight(exact, run({ mode: "free" }, [{ kind: "warp", off: 0 }, { ok: false }])).exacts).toBe(1);
    const rush = (right: number) => afterRush(first, { score: 1000, right, longest: 3, answered: [], missed: [] } as never, () => null, DAY);
    expect(rush(14).looks).toEqual(["cap"]);
    expect(newLooks(first, rush(15))).toEqual(["flames"]);
    let week = EMPTY;
    for (let i = 0; i < 7; i++) week = afterFlight(week, run({ day: `2027-03-1${i}` }, [{}, { ok: false }]));
    expect(week.looks).toEqual(["cap", "moon"]);
    let far = EMPTY;
    for (let i = 0; i < 99; i++) far = afterStop(far, troo(`x${i}`), i % 2 === 0, DAY);
    expect(far.looks).toEqual([]);
    expect(afterStop(far, troo("x5"), true, DAY).looks).toEqual([]);
    expect(afterStop(far, troo("x99"), false, DAY).looks).toEqual(["helmet"]);
  });
  it("wears the season's by itself, and keeps it if you fly while it's out", () => {
    expect(seasonLook("2026-12-17")).toBeNull();
    expect(seasonLook("2026-12-18")).toBe("santa");
    expect(seasonLook("2026-12-26")).toBe("santa");
    expect(seasonLook("2026-12-27")).toBeNull();
    expect(seasonLook("2026-12-31")).toBe("party");
    expect(seasonLook("2027-01-02")).toBe("party");
    expect(seasonLook("2027-01-03")).toBeNull();
    expect(inItsDays({}, "2026-12-24")).toBe(false);
    expect(wornOn(EMPTY, "2026-12-24")).toBe("santa");
    expect(wornOn({ wear: "none" }, "2026-12-24")).toBeNull();
    expect(wornOn({ wear: "specs" }, "2026-12-24")).toBe("specs");
    const eve = afterFlight(EMPTY, run({ day: "2026-12-24" }, [{}, { ok: false }]));
    expect(eve.looks).toEqual(["cap", "santa"]);
    expect(wornOn(eve, "2027-07-04")).toBe("santa");
    // A stop on its own doesn't: it takes a landing.
    expect(afterStop(EMPTY, troo("a"), true, "2026-12-24").looks).toEqual([]);
  });
  it("says how far along each one is, and what's left to do", () => {
    const p = caught(EMPTY, "swapped", 1);
    expect(lookProgress(lookOf("specs"), p)).toEqual({ have: 1, goal: 3, earned: false });
    expect(toEarn(lookOf("specs"), p)).toBe("Catch 2 more “Swapped photo” lies and it’s yours.");
    expect(toEarn(lookOf("specs"), caught(p, "swapped", 1, 8))).toBe("Catch 1 more “Swapped photo” lie and it’s yours.");
    expect(toEarn(lookOf("third"), EMPTY)).toBe("Catch 4 “Made with AI” lies and it’s yours.");
    expect(toEarn(lookOf("flames"), { ...EMPTY, best: { ...EMPTY.best, rushRight: 9 } })).toBe("Get 15 right in one Rush. Best so far: 9.");
    expect(toEarn(lookOf("helmet"), p)).toBe("Uncover 100 stories. So far: 1.");
    expect(toEarn(lookOf("crown"), p)).toBe("Land a perfect flight.");
    // Past its goal, and earned: full, and no further.
    expect(lookProgress(lookOf("specs"), caught(EMPTY, "swapped", 6))).toEqual({ have: 3, goal: 3, earned: true });
  });
  it("is read back with the rest, without anything it doesn't know", () => {
    const p = { ...caught(EMPTY, "scam", 2), seen: 1 };
    expect(readProgress(JSON.stringify(p))).toEqual(p);
    const odd = readProgress(JSON.stringify({ ...EMPTY, looks: ["crown", "jetpack", "crown", 4], wear: "jetpack", seen: 9 }));
    expect(odd).toMatchObject({ looks: ["crown"], wear: null, seen: 1 });
    // Something it hasn't earned doesn't stay on.
    expect(readProgress(JSON.stringify({ ...EMPTY, looks: ["crown"], wear: "cap" })).wear).toBeNull();
    expect(readProgress(JSON.stringify({ ...EMPTY, looks: ["crown"], wear: "none" })).wear).toBe("none");
    // Kept before there were looks: what was done already counts.
    const { looks: _l, wear: _w, seen: _s, perfects: _p, exacts: _e, ...older } = { ...EMPTY, flights: 3, tricks: { quote: [2, 1] } };
    expect(readProgress(JSON.stringify(older))).toMatchObject({ looks: ["stache", "cap"], wear: "cap", seen: 0, perfects: 0, exacts: 0 });
  });
  it("changes nothing when there's nothing new", () => {
    expect(withLooks(EMPTY)).toBe(EMPTY);
    expect(withLooks(EMPTY, DAY)).toBe(EMPTY);
  });
  it("fits under whatever is over it: a tall hat makes Oo smaller, and no hat leaves it alone", () => {
    expect(fitted(54, 0, 16)).toEqual({ eye: 54, down: 0 });
    for (const k of FEAT_LOOKS.concat(TRICK_LOOKS)) {
      const f = fitted(54, k.up, 16);
      expect(f.eye, k.id).toBeLessThanOrEqual(54);
      // Its feet stay where they were, and its hat within the room.
      expect(f.down + f.eye).toBeCloseTo(54);
      expect(f.down - f.eye * k.up).toBeGreaterThanOrEqual(-16.001);
      expect(f.eye, k.id).toBeGreaterThan(26);
    }
  });
});
