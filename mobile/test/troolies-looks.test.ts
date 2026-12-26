import { describe, expect, it } from "vitest";
import { startRun, type Mark, type Run } from "../src/lib/troolies/game";
import { FEAT_LOOKS, LOOKS, TRICK_LOOKS, dressed, fitted, inItsDays, isLook, lookFor, lookOf, lookProgress, newLooks, nextLook, seasonLook, tellsOfLook, toEarn, withLooks, wornOn, type LookId } from "../src/lib/troolies/looks";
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
  it("knows which look you're nearest to: one you've begun, with the fewest to go", () => {
    // Nothing begun yet: one that takes a single try.
    expect(nextLook(EMPTY)!.left).toBe(1);
    const p = caught(caught(EMPTY, "quote", lookFor("quote").goal - 1), "stretched", 1);
    expect(nextLook({ ...p, looks: ["cap", "monocle", "crown"] })).toMatchObject({ look: { id: "stache" }, left: 1 });
    // Never the season's, and nothing once they're all yours.
    expect(nextLook({ ...EMPTY, looks: LOOKS.filter((k) => !k.days).map((k) => k.id) })).toBeNull();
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
    const chosen = dressed(there, "none");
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
  it("gives the others for landing, a perfect flight, an exact year, a hot Rush, days in a row and a sky full of stories", () => {
    const first = afterFlight(EMPTY, run({}, [{}, { ok: false }]), DAY);
    expect(first.looks).toEqual(["cap"]);
    expect(first.perfects).toBe(0);
    const perfect = afterFlight(first, run({ mode: "free" }), DAY);
    expect(newLooks(first, perfect)).toEqual(["crown"]);
    // The exact year counts the moment it's hit, not on landing.
    const when: Story = { ...troo("w"), kind: "warp", year: 1999, from: 1950, to: 2026 } as never;
    expect(afterStop(first, when, true, DAY, { off: 1 }).looks).toEqual(["cap"]);
    expect(afterStop(first, troo("w2"), true, DAY).exacts).toBe(0);
    const exact = afterStop(first, when, true, DAY, { off: 0 });
    expect(exact.exacts).toBe(1);
    expect(newLooks(first, exact)).toEqual(["monocle"]);
    expect(afterFlight(exact, run({ mode: "free" }, [{ kind: "warp", off: 0 }, { ok: false }]), DAY).exacts).toBe(1);
    const rush = (right: number) => afterRush(first, { score: 1000, right, longest: 3, answered: [], missed: [] } as never, () => null, DAY);
    expect(rush(14).looks).toEqual(["cap"]);
    expect(newLooks(first, rush(15))).toEqual(["flames"]);
    // One for the third day in a row, and one for a week of them, each on a planet of its own.
    let week = EMPTY;
    const after = [0, 1, 2, 3, 4, 5, 6].map((i) => (week = afterFlight(week, run({ day: `2027-03-1${i}` }, [{}, { ok: false }]), `2027-03-1${i}`)).looks);
    expect(after.map((x) => x.length)).toEqual([1, 1, 2, 2, 2, 2, 3]);
    expect(week.looks).toEqual(["cap", "moon", "rings"]);
    // All seven days of the week, however long that takes.
    let tour = EMPTY;
    for (let i = 0; i < 7; i++) {
      expect(tour.looks).not.toContain("rings");
      const day = new Date(Date.UTC(2027, 2, 10 + i * 8)).toISOString().slice(0, 10);
      tour = afterFlight(tour, run({ day }, [{}, { ok: false }]), day);
    }
    expect(tour.looks).toEqual(["cap", "rings"]);
    let far = EMPTY;
    const last = lookOf("helmet").goal - 1;
    for (let i = 0; i < last; i++) far = afterStop(far, troo(`x${i}`), i % 2 === 0, DAY);
    expect(far.looks).toEqual([]);
    expect(afterStop(far, troo("x5"), true, DAY).looks).toEqual([]);
    expect(afterStop(far, troo(`x${last}`), false, DAY).looks).toEqual(["helmet"]);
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
    const eve = afterFlight(EMPTY, run({ day: "2026-12-24" }, [{}, { ok: false }]), "2026-12-24");
    expect(eve.looks).toEqual(["cap", "santa"]);
    // A stop on its own doesn't: it takes a landing.
    expect(afterStop(EMPTY, troo("a"), true, "2026-12-24").looks).toEqual([]);
    // A free flight counts on the day it lands, whenever it set off; the day's flight on its own day.
    const free = run({ mode: "free", day: "2026-12-17" }, [{}, { ok: false }]);
    expect(afterFlight(EMPTY, free, "2026-12-20").looks).toEqual(["cap", "santa"]);
    expect(afterFlight(EMPTY, { ...free, day: "2026-12-26" }, "2027-01-10").looks).toEqual(["cap"]);
    expect(afterFlight(EMPTY, run({ day: "2026-12-26" }, [{}, { ok: false }]), "2026-12-28").looks).toEqual(["cap", "santa"]);
  });
  it("dresses itself for each season as it comes, also with looks earned, until you choose", () => {
    const eve = afterFlight(EMPTY, run({ day: "2026-12-24" }, [{}, { ok: false }]), "2026-12-24");
    expect(["2026-12-26", "2026-12-28", "2026-12-31", "2027-01-05", "2027-12-20"].map((day) => wornOn(eve, day))).toEqual(["santa", "cap", "party", "cap", "santa"]);
    // Something new earned while a season is on goes over the season's, and stays when it's over.
    const tall = afterStop({ ...eve, tricks: { stretched: [4, 0] } }, lie("tall", "stretched"), true, "2026-12-25");
    expect(newLooks(eve, tall)).toEqual(["tall"]);
    expect(["2026-12-25", "2026-12-31", "2027-01-05", "2027-12-20"].map((day) => wornOn(tall, day))).toEqual(["tall", "party", "tall", "santa"]);
    // Taking the season's again, from the looks page, before it's earned.
    expect(wornOn(dressed({ ...tall, looks: ["cap", "tall"] }, null), "2026-12-25")).toBe("santa");
    // Chosen by hand, it stays on whatever the season; so does nothing at all.
    for (const day of ["2026-12-25", "2026-12-31", "2027-07-04"]) {
      expect(wornOn(dressed(eve, "santa"), day)).toBe("santa");
      expect(wornOn(dressed(tall, "cap"), day)).toBe("cap");
      expect(wornOn(dressed(tall, "none"), day)).toBeNull();
    }
    // What you chose stays on, also once something new is earned (its story shows it on Oo for a moment); by itself, Oo puts the newest on.
    const quotes = lookFor("quote").goal;
    expect(wornOn(caught(dressed(eve, "none"), "quote", quotes), DAY)).toBeNull();
    expect(wornOn(caught(eve, "quote", quotes), DAY)).toBe("stache");
  });
  it("says how far along each one is, and what's left to do", () => {
    const p = caught(EMPTY, "swapped", 1);
    expect(lookProgress(lookOf("specs"), p)).toEqual({ have: 1, goal: 4, earned: false });
    expect(toEarn(lookOf("specs"), p)).toBe("Catch 3 more swapped photos.");
    expect(toEarn(lookOf("specs"), caught(p, "swapped", 2, 8))).toBe("Catch 1 more swapped photo.");
    expect(toEarn(lookOf("third"), EMPTY)).toBe("Catch 6 AI fakes.");
    expect(["paper", "bait"].map((id) => toEarn(lookOf(id as "paper"), EMPTY))).toEqual(["Catch 2 pieces of old news.", "Catch 2 scams."]);
    expect(toEarn(lookOf("flames"), { ...EMPTY, best: { ...EMPTY.best, rushRight: 9 } })).toBe("Get 15 right in one Rush. Best\u00a0so\u00a0far:\u00a09.");
    expect(toEarn(lookOf("helmet"), p)).toBe("Uncover 150 stories. So\u00a0far:\u00a01.");
    expect(toEarn(lookOf("crown"), p)).toBe("Land a perfect flight.");
    // Past its goal, and earned: full, and no further.
    expect(lookProgress(lookOf("specs"), caught(EMPTY, "swapped", 6))).toEqual({ have: 4, goal: 4, earned: true });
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
    const { looks: _l, lastLook: _d, wear: _w, seen: _s, perfects: _p, exacts: _e, ...older } = { ...EMPTY, flights: 3, tricks: { quote: [3, 1] } };
    const back = readProgress(JSON.stringify(older));
    expect(back).toMatchObject({ looks: ["stache", "cap"], lastLook: null, wear: null, seen: 0, perfects: 0, exacts: 0 });
    expect(wornOn(back, DAY)).toBe("cap");
    expect(readProgress(JSON.stringify({ ...EMPTY, lastLook: "yesterday" })).lastLook).toBeNull();
  });
  it("changes nothing when there's nothing new", () => {
    expect(withLooks(EMPTY, null)).toBe(EMPTY);
    expect(withLooks(EMPTY, DAY, true)).toBe(EMPTY);
    // In a season too, until a flight lands.
    expect(withLooks(EMPTY, "2026-12-24")).toBe(EMPTY);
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
  it("says there's a new look on the day it came, and longer only when you've picked what Oo wears yourself", () => {
    const won = { looks: ["cap", "third"] as LookId[], seen: 1, lastLook: "2027-01-05", wear: null };
    expect(["2027-01-05", "2027-01-06"].map((day) => tellsOfLook(won, day))).toEqual([true, false]);
    expect(tellsOfLook({ ...won, wear: "cap" }, "2027-01-09")).toBe(true);
    expect(tellsOfLook({ ...won, wear: "none" }, "2027-01-09")).toBe(true);
    expect(tellsOfLook({ ...won, seen: 2 }, "2027-01-05")).toBe(false);
  });
});
