import { describe, expect, it } from "vitest";
import { seeded } from "../src/lib/stars";
import { BUILT_IN, storiesOf } from "../src/lib/troolies/deck";
import { AHEAD, comingUp, dailyFlight, dayAfter, FIRST_DAY, known, punched, type Met } from "../src/lib/troolies/flight";
import { afterStop, EMPTY } from "../src/lib/troolies/progress";
import { LOST_EVERY, LOST_THINGS, strayFor, strayStories } from "../src/lib/troolies/strays";
import type { Story } from "../src/lib/troolies/types";

const all = storiesOf(BUILT_IN);
const every = { fits: () => true, rand: seeded(3) };
/** Somebody who has flown each day's flight up to `days` of them, and got every third stop wrong; and the day after. */
function flown(days: number): { met: Record<string, Met | undefined>; today: string } {
  let p = EMPTY;
  let day = FIRST_DAY;
  for (let i = 0, k = 0; i < days; i++, day = dayAfter(day)) {
    for (const s of known(dailyFlight(BUILT_IN, day, null, p.met), i)) p = { ...p, met: afterStop(p, s, k++ % 3 !== 0, day).met };
  }
  return { met: p.met, today: day };
}

describe("what drifts by on the title screen", () => {
  it("is lost property with a joke of its own, never one that could be taken for a fact", () => {
    expect(new Set(LOST_THINGS.map((x) => x.emoji)).size).toBe(LOST_THINGS.length);
    expect(new Set(LOST_THINGS.map((x) => x.says)).size).toBe(LOST_THINGS.length);
    for (const { says } of LOST_THINGS) {
      expect(says.length, says).toBeLessThanOrEqual(40);
      expect(says, says).toMatch(/^[A-Z].*[.?!]$/);
      expect(says, says).not.toMatch(/['"—\d]/);
    }
    // One after another, a day's are all different, and the next day begins with another.
    const lost = (day: number) => LOST_THINGS.map((_x, i) => strayFor(i * LOST_EVERY + 2, day, [], { met: {}, had: new Set(), ...every }).says);
    expect(new Set(lost(5)).size).toBe(LOST_THINGS.length);
    expect(lost(5)[0]).not.toBe(lost(6)[0]);
  });

  it("is a story you've heard before today, with the punch line you know, and none that the coming week tells", () => {
    const { met, today } = flown(20);
    const soon = comingUp(BUILT_IN, today, met);
    const from = strayStories(all, met, today, soon);
    expect(from.length).toBeGreaterThan(60);
    for (const s of from) {
      expect(met[s.id], s.id).toBeDefined();
      expect(soon.get(s.id) ?? AHEAD, s.id).toBeGreaterThanOrEqual(AHEAD);
      // (Its next telling ends on the other one.)
      const again = punched(all.find((x) => x.id === s.id)!, met, today);
      if (s.kind === "claim") expect(again.punch, s.id).not.toBe(s.punch);
    }
    // Nothing from today's own flight, once it's flown.
    const [first] = from;
    const now = { ...met, [first!.id]: { ...met[first!.id]!, last: today } };
    expect(strayStories(all, now, today, soon).map((s) => s.id)).not.toContain(first!.id);
    expect(strayStories(all, {}, today, soon)).toEqual([]);
  });

  it("takes turns: every third one is lost property, and of the stories, every other one fooled you", () => {
    const { met, today } = flown(12);
    const from = strayStories(all, met, today, comingUp(BUILT_IN, today, met));
    const had = new Set<string>();
    const by: Story[] = [];
    for (let n = 0; n < 30; n++) {
      const is = strayFor(n, 12, from, { met, had, ...every });
      expect(is.story === null, String(n)).toBe(n % LOST_EVERY === LOST_EVERY - 1);
      if (!is.story) continue;
      if (n % 2 === 0) expect(met[is.story.id]!.ok, is.story.id).toBeLessThan(met[is.story.id]!.n);
      expect(is).toMatchObject({ emoji: is.story.emoji, says: is.story.punch });
      had.add(is.story.id);
      by.push(is.story);
    }
    expect(new Set(by).size).toBe(by.length);
  });

  it("never says what doesn't fit, and has something lost to show when there's no story to tell", () => {
    const { met, today } = flown(12);
    const from = strayStories(all, met, today, comingUp(BUILT_IN, today, met));
    const fits = (says: string) => says.length <= 24;
    for (let n = 0; n < 12; n++) {
      const { story, says } = strayFor(n, 3, from, { met, had: new Set(), fits, rand: every.rand });
      if (story) expect(says.length).toBeLessThanOrEqual(24);
    }
    expect(strayFor(0, 3, from, { met, had: new Set(from.map((s) => s.id)), ...every }).story).toBeNull();
    expect(strayFor(0, 3, [], { met: {}, had: new Set(), ...every }).story).toBeNull();
  });
});
