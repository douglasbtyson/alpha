import { describe, expect, it } from "vitest";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { DAY_PLANETS, planetOf } from "../src/lib/troolies/days";
import { asFib } from "../src/lib/troolies/fib";
import { dayAfter, inSeason } from "../src/lib/troolies/flight";
import { startRun, type Mark, type Run } from "../src/lib/troolies/game";
import { capsSize, wordWidth, wordsSize } from "../src/lib/troolies/layout";
import { lookOf } from "../src/lib/troolies/looks";
import { EMPTY, afterFlight, afterStop, readProgress, type Progress } from "../src/lib/troolies/progress";
import { DAY_LINES, tagline } from "../src/lib/troolies/taglines";
import type { Claim, Story } from "../src/lib/troolies/types";
import { ENOUGH, FLIERS, FLIER_IDS, GUESSED, NO_WEEKS, bestOn, calledAs, dinnerStory, evenText, evened, flierFor, guessed, heard, lineUp, atStake, perfectRun, toBeat, weekOf, weekText, weekToTell, weeksFrom, withFlight, type FlierId, type Tally, type Weeks } from "../src/lib/troolies/week";

/** Sun Day, December 27, 2026, and the days after it. */
const SUN = "2026-12-27";
const day = (n: number) => Array.from({ length: n }).reduce<string>((d) => dayAfter(d), SUN);
const claims = BUILT_IN.claims.filter((c) => !c.months);
const troos = claims.filter((c) => c.troo);
const lies = claims.filter((c) => !c.troo);
const EMPTY_WEEK: Tally = { of: SUN, flights: 0, free: 0, dark: 0, perfect: 0, right: [0, 0], kinds: {}, troo: [0, 0], first: 0, stars: [0, 0], bluffs: [0, 0], stuck: [0, 0], longest: 0, even: 0, fell: {} };

/** A flight that has landed: these stories, and how each went. */
function landed(when: string, went: { story: Story; ok: boolean; mark?: Partial<Mark> }[], over: Partial<Run> = {}): Run {
  const stops = went.map((x) => x.story);
  const marks = went.map(({ story, ok, mark }) => ({ id: story.id, kind: story.kind, ok, points: ok ? 100 : 0, ...mark }));
  return { ...startRun("daily", when, stops, planetOf(when).id), at: stops.length, marks, ...over };
}
/** Eight stops with so many right. */
const flight = (when: string, right: number, over: Partial<Run> = {}) => landed(when, claims.slice(0, 8).map((story, i) => ({ story, ok: i < right })), over);
/** Flights on these days of the week, all landed. */
const flown = (days: readonly number[], right = 6, from: Progress = EMPTY) => days.reduce((p, n) => afterFlight(p, flight(day(n), right), day(n)), from);

describe("a week of Troolies", () => {
  it("begins on Sun Day and ends on Saturn Day", () => {
    expect(weekOf(SUN)).toBe(SUN);
    expect(weekOf(day(6))).toBe(SUN);
    expect(weekOf(day(7))).toBe(day(7));
    expect(weekOf("2027-01-01")).toBe(SUN);
  });

  it("keeps a tally of what you did as each flight lands", () => {
    const [warp, fib, trio, boss] = [BUILT_IN.warps[0]!, asFib(BUILT_IN.claims.find((c) => c.fib)!)!, BUILT_IN.trios[0]!, BUILT_IN.bosses[0]!];
    const run = landed(
      day(1),
      [
        // Called troo, rightly; called a lie, wrongly, with the star on it; called troo, wrongly: a bluff of Oo's believed; and called a lie, rightly: one seen through.
        { story: troos[0]!, ok: true },
        { story: troos[1]!, ok: false, mark: { gold: true } },
        { story: lies[0]!, ok: false },
        { story: lies[1]!, ok: true },
        { story: warp, ok: true, mark: { off: 0 } },
        { story: fib, ok: true, mark: { off: 1 } },
        { story: trio, ok: false },
        { story: boss, ok: true, mark: { hits: 2 } },
      ],
      { lit: [false, false, false], longest: 3, asked: [2, 3, 0], tips: [{ at: 0, bluff: false }, { at: 2, bluff: true }, { at: 3, bluff: true }] },
    );
    const { now, past } = withFlight(NO_WEEKS, run, day(1));
    expect(past).toBeNull();
    expect(now).toEqual({
      ...EMPTY_WEEK,
      flights: 1,
      dark: 1,
      right: [5, 8],
      kinds: { claim: [2, 4], warp: [1, 1], fib: [1, 1], trio: [0, 1], boss: [1, 1] },
      troo: [2, 4],
      first: 1,
      stars: [0, 1],
      bluffs: [1, 2],
      longest: 3,
      fell: lies[0]!.trick === trio.trick ? { [trio.trick]: 2 } : { [lies[0]!.trick!]: 1, [trio.trick]: 1 },
    });
    // The next one adds to it, and leaves what was kept as it was.
    const perfect = withFlight({ ...NO_WEEKS, now }, { ...flight(day(3), 8), mode: "free", longest: 8 }, day(3)).now!;
    expect(perfect).toMatchObject({ flights: 2, free: 1, dark: 1, perfect: 1, right: [13, 16], longest: 8 });
    expect(now!.right).toEqual([5, 8]);
    expect(now!.kinds.claim).toEqual([2, 4]);
  });

  it("counts a story that had always fooled you, once it doesn't", () => {
    const story = claims[5]!;
    const fooled = afterStop(EMPTY, story, false, day(0));
    expect(fooled.weeks).toEqual(NO_WEEKS);
    const twice = afterStop(fooled, story, false, day(1));
    const got = afterStop(twice, story, true, day(3));
    expect(got.weeks.now).toMatchObject({ of: SUN, even: 1 });
    // Only the first time: from then on you know it.
    expect(afterStop(got, story, true, day(4)).weeks.now!.even).toBe(1);
  });

  it("puts last week aside when a new one begins, until you've been told about it", () => {
    const first = flown([1, 2, 3]).weeks;
    const second = withFlight(first, flight(day(8), 4), day(8));
    expect(second.past).toEqual(first.now);
    expect(second.now).toMatchObject({ of: day(7), flights: 1, right: [4, 8] });
    // A flight kept from last week that only lands now is no part of this one.
    expect(withFlight(second, flight(day(6), 8), day(6))).toEqual(second);
    expect(evened(second, day(6))).toEqual(second);
    // The iPhone's clock was once two years ahead: the weeks begin again from where they really are.
    const ahead = withFlight(NO_WEEKS, flight("2029-01-03", 4), "2029-01-03");
    expect(withFlight(ahead, flight(day(1), 8), day(1)).now).toMatchObject({ of: SUN, flights: 1, right: [8, 8] });
    expect(weekToTell({ ...flown([1, 2, 3]), weeks: { ...first, told: { of: "2028-12-31", right: [1, 1] } } }, day(7))?.tally.of).toBe(SUN);
    // Told on the Saturday, it isn't put aside.
    const told = heard(first, { tally: first.now!, id: "copilot" });
    expect(withFlight(told, flight(day(8), 4), day(8)).past).toBeNull();
  });
});

describe("being told about your week", () => {
  it("comes once it's over: when Saturday's flight has landed, or in the week after", () => {
    const some = flown([1, 2, 4]);
    for (const n of [4, 5, 6]) expect(weekToTell(some, day(n)), String(n)).toBeNull();
    expect(weekToTell(flown([1, 2, 4, 6]), day(6))?.tally).toMatchObject({ of: SUN, flights: 4 });
    for (const n of [7, 10, 13]) expect(weekToTell(some, day(n))?.tally.of, String(n)).toBe(SUN);
    // Also once the new week has flights of its own; and not when it's old news.
    expect(weekToTell(flown([8, 9], 6, some), day(9))?.tally.of).toBe(SUN);
    expect(weekToTell(some, day(14))).toBeNull();
    // A Saturday in the new week whose flight has landed is about that one.
    expect(weekToTell(flown([8, 9, 13], 6, some), day(13))?.tally.of).toBe(day(7));
  });

  it("comes once", () => {
    const p = flown([1, 2, 4, 6]);
    const told = weekToTell(p, day(6))!;
    const after = { ...p, weeks: heard(p.weeks, told) };
    expect(weekToTell(after, day(6))).toBeNull();
    expect(weekToTell(after, day(7))).toBeNull();
    const more = flown([7], 6, after);
    expect(weekToTell(more, day(7))).toBeNull();
    // Told late, from what was put aside: it's put away.
    const late = flown([8], 6, flown([1, 2, 4]));
    expect(heard(late.weeks, weekToTell(late, day(8))!).past).toBeNull();
    expect(heard(late.weeks, weekToTell(late, day(8))!).now).toEqual(late.weeks.now);
  });

  it("lines up the kinds of flier you've been, each once, this one last", () => {
    const p = flown([1, 2, 4]);
    const { id } = weekToTell(p, day(8))!;
    expect(weekToTell(p, day(8))!.all).toEqual([id]);
    const others = FLIER_IDS.filter((x) => x !== id);
    const been = [others[0]!, others[1]!, others[0]!];
    const again = weekToTell({ ...p, weeks: { ...p.weeks, been } }, day(8))!;
    // (The latest is first in what's kept.)
    expect(again.all).toEqual([others[1]!, others[0]!, again.id].filter((x, i, all) => all.lastIndexOf(x) === i));
  });

  it("has to have something to go by", () => {
    expect(weekToTell(EMPTY, day(7))).toBeNull();
    expect(weekToTell(flown([1, 2]), day(7))).toBeNull();
    expect(ENOUGH.days).toBe(3);
    // Kept before there were weeks: the days are there, but nothing of how they went.
    expect(weekToTell({ ...flown([1, 2, 3]), weeks: NO_WEEKS }, day(7))).toBeNull();
  });

  it("shows the seven days, the best of them, and what got you the most", () => {
    // Six lies told as true each time: whichever trick is the most of them is what got you.
    const fooled = (n: number) => landed(day(n), lies.slice(0, 8).map((story, i) => ({ story, ok: i > 5 })));
    const p = [0, 2, 5].reduce((q, n) => afterFlight(q, fooled(n), day(n)), EMPTY);
    p.days[day(2)]!.score = 4100;
    const told = weekToTell(p, day(8))!;
    expect(told.days.map((d) => d.planet)).toEqual(DAY_PLANETS.map((x) => x.id));
    expect(told.days.map((d) => d.score !== null)).toEqual([true, false, true, false, false, true, false]);
    expect(told.best).toBe(4100);
    const { trick, times } = { trick: told.trick!.id, times: told.trick!.times };
    expect(times).toBe(Math.max(...Object.values(told.tally.fell)));
    expect(told.tally.fell[trick]).toBe(times);
    // Once each isn't anything to speak of.
    const one = { ...p, weeks: { ...p.weeks, now: { ...p.weeks.now!, fell: { old: 1, scam: 1 } } } };
    expect(weekToTell(one, day(8))!.trick).toBeNull();
  });

  it("lets you get even with what got you most, and counts how far you've got", () => {
    const old = { id: "old", times: 3 } as const;
    expect([0, 1, 2, 3, 5].map((back) => evenText(old, back))).toEqual(["Old news got you 3 times.", "1 back. 2 to go!", "2 back. 1 to go!", "You and old news are even.", "You and old news are even."]);
    expect(evenText({ id: "ai", times: 2 }, 0)).toBe("AI fakes got you twice.");
  });

  it("says what you were the week before, and only when it's so that you did better", () => {
    let p = flown([1, 2, 4], 5);
    const first = weekToTell(p, day(7))!;
    expect(first.was).toBeNull();
    p = { ...p, weeks: heard(p.weeks, first) };
    expect(weekToTell(flown([8, 9, 10], 7, p), day(14))!.was).toEqual({ id: first.id, better: true });
    expect(weekToTell(flown([8, 9, 10], 5, p), day(14))!.was).toEqual({ id: first.id, better: false });
    // With a week in between, it isn't last week anymore.
    expect(weekToTell(flown([15, 16, 17], 7, p), day(21))!.was).toBeNull();
  });
});

/** A week that makes you each kind of flier. */
const WEEKS: Record<FlierId, Partial<Tally>> = {
  comeback: { even: 4 },
  believer: { troo: [16, 20] },
  doubter: { troo: [4, 20] },
  unfoolable: { right: [38, 40] },
  showoff: { perfect: 2 },
  traveler: { kinds: { warp: [6, 6] } },
  calculator: { kinds: { guess: [5, 6] } },
  egghead: { kinds: { eggs: [5, 5] } },
  cracker: { kinds: { boss: [7, 7] } },
  popper: { kinds: { trio: [5, 6] } },
  fixer: { kinds: { fib: [6, 6] }, first: 4 },
  bloodhound: { kinds: { fishy: [5, 5] } },
  heckler: { kinds: { tale: [3, 3] } },
  locksmith: { kinds: { twisted: [3, 3] } },
  surething: { stars: [7, 7] },
  firework: { stars: [1, 5] },
  whisperer: { bluffs: [3, 3] },
  friend: { bluffs: [0, 3] },
  stoneface: { stuck: [4, 4] },
  weathervane: { stuck: [1, 4] },
  nightpilot: { dark: 3 },
  hothand: { longest: 10 },
  explorer: { free: 5 },
  sport: { right: [16, 40] },
  flipper: { troo: [8, 16] },
  copilot: {},
};
const week = (id: FlierId): Tally => ({ ...EMPTY_WEEK, flights: 5, right: [28, 40], ...WEEKS[id] });

describe("the three you're shown before you're told", () => {
  const sundays = Array.from({ length: 40 }, (_, i) => day(7 * i));
  /** A whole week in which everything came up, and nothing stood out but what makes you that one. */
  const full = (id: FlierId, of: string): Tally => {
    const plain: Tally = { ...EMPTY_WEEK, of, flights: 6, right: [28, 40], troo: [9, 17], stars: [2, 3], bluffs: [1, 2], stuck: [1, 2], kinds: { warp: [2, 5], guess: [2, 4], eggs: [3, 5], boss: [5, 8], trio: [2, 4], fib: [2, 4], fishy: [1, 2], tale: [1, 3], twisted: [1, 3] } };
    return { ...plain, ...WEEKS[id], kinds: { ...plain.kinds, ...WEEKS[id].kinds } };
  };
  it("are what you were, and two lies about you by the same numbers, each dressed as itself", () => {
    for (const id of FLIER_IDS)
      for (const of of sundays) {
        const tally = full(id, of);
        const three = lineUp({ tally, id });
        expect(three, id).toHaveLength(3);
        expect(three).toContain(id);
        for (const x of three) if (x !== id) expect(FLIERS[x].how(tally), `${x} beside ${id}`).toBe(0);
        expect(new Set(three.map((x) => FLIERS[x].wears)).size).toBe(3);
        // The same three, in the same order, however often you look.
        expect(lineUp({ tally, id })).toEqual(three);
      }
  });
  it("have its opposite among them, when it has one and that isn't so", () => {
    for (const [a, b] of [["believer", "doubter"], ["whisperer", "friend"], ["surething", "firework"], ["stoneface", "weathervane"], ["unfoolable", "sport"], ["showoff", "nightpilot"]] as const)
      for (const of of sundays.slice(0, 5)) {
        expect(lineUp({ tally: full(a, of), id: a })).toContain(b);
        expect(lineUp({ tally: full(b, of), id: b })).toContain(a);
      }
  });
  it("say nothing of what never came up that week", () => {
    // Nobody takes themselves for a Locksmith who has never seen a lock.
    for (const of of sundays) {
      const three = lineUp({ tally: { ...week("believer"), of }, id: "believer" });
      expect(three).toHaveLength(3);
      for (const x of three) expect(FLIERS[x].by, x).toBeUndefined();
    }
  });
  it("have you standing anywhere, about as often", () => {
    const at = [0, 0, 0];
    for (const id of FLIER_IDS) for (const of of sundays) at[lineUp({ tally: full(id, of), id }).indexOf(id)]!++;
    for (const n of at) expect(n / (FLIER_IDS.length * sundays.length)).toBeGreaterThan(0.28);
    for (const n of at) expect(n / (FLIER_IDS.length * sundays.length)).toBeLessThan(0.39);
  });
  it("tell you how that went in turns, and fit where they stand", () => {
    for (const knew of [true, false]) expect(new Set([0, 7, 14].map((n) => guessed(knew, day(n)))).size).toBe(3);
    expect(guessed(true, "2026-12-13")).toBe(guessed(true, day(7)));
    for (const text of ["ONE OF THESE WAS YOU", ...GUESSED.knew, ...GUESSED.no]) expect(capsSize(text, 272, 16, 1), text).toBeGreaterThan(12);
    // (The narrowest card, on the smallest iPhone.)
    for (const id of FLIER_IDS) expect(wordsSize(calledAs(id).replace(/^the /, ""), 71, 14, 0), id).toBeGreaterThan(10.5);
  });
});

describe("what kind of flier you were", () => {
  it("is what stood out, for every kind there is", () => {
    for (const id of FLIER_IDS) expect(flierFor(week(id), []), id).toBe(id);
  });

  it("isn't the same thing week after week, when there's something else to say", () => {
    const both = { ...week("traveler"), even: 4 };
    const [one, other] = [flierFor(both, []), flierFor(both, [flierFor(both, [])])];
    expect(new Set([one, other])).toEqual(new Set(["traveler", "comeback"]));
    // The week after that, the one you were last isn't it.
    expect(flierFor(both, [other, one])).toBe(one);
    expect(flierFor(both, [one, other])).not.toBe(one);
    // Whatever it says is so: with nothing else to say, it's said again rather than made up.
    expect(flierFor(week("copilot"), ["copilot", "copilot"])).toBe("copilot");
  });

  it("isn't handed out for next to nothing", () => {
    const small: Tally = { ...EMPTY_WEEK, right: [9, 14], troo: [6, 9], kinds: { warp: [2, 2], guess: [2, 2], eggs: [3, 3], boss: [3, 3], trio: [2, 2], fib: [2, 2] }, first: 2, stars: [3, 3], bluffs: [1, 1], stuck: [2, 2], dark: 1, perfect: 1, longest: 7, free: 2, even: 2 };
    expect(flierFor(small, [])).toBe("copilot");
    // Three of three fibs, but none of them right away, is no Fixer.
    expect(FLIERS.fixer.how({ ...small, kinds: { fib: [4, 4] }, first: 1 })).toBe(0);
  });

  it("says why, with the numbers it goes by, in Oo's own words", () => {
    const says = (id: FlierId, over: Partial<Tally> = {}) => FLIERS[id].says({ ...week(id), ...over });
    // Every number in a line is one of that week's own.
    const numbers: Record<FlierId, number[]> = {
      comeback: [4], believer: [16, 20], doubter: [16, 20], unfoolable: [], showoff: [2], traveler: [6, 6], calculator: [5, 6], egghead: [5, 5], cracker: [7, 7], popper: [5, 6], fixer: [6, 6, 4], bloodhound: [5, 5], heckler: [3, 3], locksmith: [3, 3],
      surething: [7], firework: [4], whisperer: [3], friend: [3], stoneface: [4], weathervane: [3], nightpilot: [3], hothand: [10], explorer: [5], sport: [24], flipper: [8, 8], copilot: [5, 40],
    };
    for (const id of FLIER_IDS) expect((says(id).match(/\d+/g) ?? []).map(Number), id).toEqual(numbers[id]);
    expect(says("believer")).toBe("You said troo 16 times out of 20. Lies love you.");
    expect(says("doubter")).toBe("You said lie 16 times out of 20. Even the truth got nervous.");
    expect(says("popper")).toContain("5 of 6 lies popped. One got away.");
    expect(says("popper", { kinds: { trio: [8, 10] } })).toBe("8 of 10 lies popped. The others send their regards.");
    expect(says("popper", { kinds: { trio: [5, 5] } })).toContain("No truths were harmed.");
    expect(says("bloodhound", { kinds: { fishy: [3, 4] } })).toBe("3 of 4 fishy posts sniffed out. Who’s a good flier?");
    expect(says("firework")).toContain("You burned 4 gold stars.");
    expect(says("surething")).toContain("7 gold stars, and not one burned.");
    expect(says("surething", { stars: [6, 7] })).toContain("6 of 7 gold stars paid off.");
    expect(says("whisperer", { bluffs: [2, 2] })).toContain("I bluffed twice.");
    expect(says("friend")).toContain("you believed me 3 times.");
    expect(says("stoneface")).toBe("I asked if you were sure 4 times. You never blinked.");
    expect(says("weathervane", { stuck: [1, 3] })).toContain("you switched twice.");
    expect(says("sport")).toContain("24 got past you");
    expect(says("copilot")).toContain("5 flights, 40 stories.");
  });

  it("fits on the page, in the app's own spelling, and scolds nobody", () => {
    const seen = new Set<string>();
    for (const id of FLIER_IDS) {
      const { name, wears } = FLIERS[id];
      const line = FLIERS[id].says(week(id));
      expect(line.length, line).toBeLessThanOrEqual(76);
      expect(line, line).not.toMatch(/['"]|—|viral|scoop|undefined|NaN|wrong|bad\b/i);
      expect(name.length, id).toBeLessThanOrEqual(3);
      // At 22 points at the least, on the narrowest iPhone.
      for (const word of name.slice(1)) expect(wordWidth(word.toUpperCase()) * 22, word).toBeLessThanOrEqual(320 - 48);
      expect(lookOf(wears)?.id, id).toBe(wears);
      seen.add(name.join(" ")).add(line);
    }
    expect(seen.size).toBe(FLIER_IDS.length * 2);
  });

  it("is told to a friend in a sentence, with a question at its end", () => {
    expect(calledAs("traveler")).toBe("the Time Traveler");
    expect(calledAs("friend")).toBe("Oo’s Best Friend");
    expect(calledAs("whisperer")).toBe("the Oo Whisperer");
    expect(calledAs("copilot")).toBe("the Co-Pilot");
    expect(weekText({ id: "believer", tally: week("believer") })).toBe("This week in Troolies I was the Believer.\n“You said troo 16 times out of 20. Lies love you.”\n28 of 40 right. What would you be?");
  });
});

describe("the story to tell at dinner", () => {
  const met = (list: readonly Claim[], last: string, n = 1): Progress["met"] => Object.fromEntries(list.map((c) => [c.id, { n, ok: 1, last }]));

  it("is the one people like best of the Troo or Lies you met that week", () => {
    const fun = (n: number) => claims.filter((c) => c.fun === n);
    const week = { ...met(fun(5).slice(0, 2), day(-0)), ...met(fun(3).slice(0, 9), day(3)), ...met(fun(5).slice(2, 9), day(7)) };
    expect(fun(5).slice(0, 2)).toContain(dinnerStory(storiesOf(BUILT_IN), week, SUN));
    // One you hadn't heard before, if there is one.
    const heardBefore = { ...met(fun(5).slice(0, 5), day(2), 3), ...met([fun(5)[5]!], day(3)) };
    expect(dinnerStory(storiesOf(BUILT_IN), heardBefore, SUN)).toBe(fun(5)[5]);
    expect(dinnerStory(storiesOf(BUILT_IN), {}, SUN)).toBeNull();
    // Only a Troo or Lie: the others are too much to tell between two bites.
    expect(dinnerStory(storiesOf(BUILT_IN), { [BUILT_IN.trios[0]!.id]: { n: 1, ok: 1, last: day(1) } }, SUN)).toBeNull();
  });

  it("isn't about a season that's over", () => {
    const christmas = BUILT_IN.claims.filter((c) => c.months?.includes(12) && !c.months.includes(1));
    expect(christmas.length).toBeGreaterThan(0);
    const got = dinnerStory(storiesOf(BUILT_IN), met(christmas, day(1)), SUN);
    expect(got === null || inSeason(got, 1)).toBe(true);
  });
});

describe("what there is to beat", () => {
  const days = { [day(2)]: { score: 3000 }, [day(9)]: { score: 4450 }, [day(10)]: { score: 9000 }, [day(16)]: { score: 5000 } };

  it("is your best on the same planet, before today", () => {
    expect(bestOn(days, day(16))).toBe(4450);
    expect(bestOn(days, day(9))).toBe(3000);
    expect(bestOn(days, day(2))).toBe(0);
    expect(toBeat(days, day(16))).toBe("Troosday best: 4,450. Beat it.");
    expect(toBeat(days, day(4))).toBeNull();
    // A perfect flight can hardly be beaten, so it isn't asked for.
    const best = (grid: string) => toBeat({ [day(2)]: { score: 3000, grid: "🟢🟢🌟" }, [day(9)]: { score: 9350, grid } }, day(16));
    expect(best("🟢🎯🟡🌟")).toBe("Troosday best: 9,350. Again?");
    expect(best("🟢🎯⚫🌟")).toBe("Troosday best: 9,350. Beat it.");
    expect(best("🟢🎯🟡🟢")).toBe("Troosday best: 9,350. Beat it.");
  });

  it("is a run of perfect flights for somebody who never misses, however many days went by between them", () => {
    const flights = (...grids: string[]) => Object.fromEntries(grids.map((grid, i) => [day(1 + 2 * i), { score: 9000, grid }]));
    const won = "🟢🎯🟡🌟";
    const run = flights(won, won, won, won);
    expect(perfectRun(run, day(20))).toBe(4);
    expect(atStake(run, day(20))).toBe("4 perfect in a row. No pressure.");
    // Only those before the day it is count, and one miss ends it, a question of The Big One too.
    expect(perfectRun(run, day(5))).toBe(2);
    expect(atStake(run, day(5))).toBeNull();
    expect(perfectRun(flights(won, "🟢⚫🟡🌟", won, won), day(20))).toBe(2);
    expect(perfectRun(flights(won, won, won, "🟢🎯🟡🟢"), day(20))).toBe(0);
    expect(perfectRun({}, day(20))).toBe(0);
    // Thor's Day has two Big Ones.
    const thor = Array.from({ length: 7 }, (_, n) => day(n)).find((d) => planetOf(d).id === "jupiter")!;
    expect(perfectRun({ [thor]: { score: 9000, grid: "🟢💥🟢🟢🎯🟡🌟" } }, day(20))).toBe(0);
    expect(perfectRun({ [thor]: { score: 9000, grid: "🟢💥🟢🌟🎯🟡🌟" } }, day(20))).toBe(1);
    expect(atStake(Object.fromEntries(Array.from({ length: 99 }, (_, n) => [`2026-0${1 + Math.floor(n / 28)}-${String(1 + (n % 28)).padStart(2, "0")}`, { score: 1, grid: won }]).filter(([d]) => planetOf(String(d)).id !== "jupiter")), day(1))!.length).toBeLessThanOrEqual(33);
  });

  it("is the first line under the title that day, in place of how the day got its name", () => {
    const beat = toBeat(days, day(16));
    expect(tagline(day(16), 0, false, beat)).toBe(beat);
    expect(tagline(day(16), 1, false, beat)).not.toBe(beat);
    expect(tagline(day(16), 0, false, null)).toBe(planetOf(day(16)).why);
    expect(tagline("2027-04-01", 0, false, beat)).toBe(DAY_LINES["04-01"]);
    for (let n = 0; n < 7; n++) expect(toBeat({ [day(n)]: { score: 10_350 } }, day(n + 7))!.length).toBeLessThanOrEqual(33);
  });
});

describe("what's kept of your weeks", () => {
  it("comes back as it was", () => {
    let p = flown([1, 2, 4]);
    p = { ...p, weeks: heard(p.weeks, weekToTell(p, day(7))!) };
    p = flown([8, 9, 10], 7, p);
    expect(readProgress(JSON.stringify(p)).weeks).toEqual(p.weeks);
    p = flown([15], 7, p);
    expect(p.weeks.past).not.toBeNull();
    expect(readProgress(JSON.stringify(p)).weeks).toEqual(p.weeks);
    expect(weekToTell(readProgress(JSON.stringify(p)), day(15))).toEqual(weekToTell(p, day(15)));
  });

  it("is read carefully, whatever is there", () => {
    expect(readProgress("{}").weeks).toEqual(NO_WEEKS);
    for (const junk of [null, undefined, 3, "x", [], { now: 4, past: "a", told: {}, been: "believer" }, { now: { of: "tomorrow" } }]) expect(weeksFrom(junk)).toEqual(NO_WEEKS);
    const odd = weeksFrom({ now: { of: day(3), right: [9, 4], troo: "no", stars: [NaN, -2], fell: { old: 2, nonsense: 5 }, kinds: { warp: [1, 2], dance: [1, 1] }, dark: -1 }, told: { of: SUN, right: [1, 2] }, been: ["believer", "nobody", 7] } as unknown);
    const kept: Weeks = { ...NO_WEEKS, now: { ...EMPTY_WEEK, right: [4, 4], fell: { old: 2 }, kinds: { warp: [1, 2] } }, told: { of: SUN, right: [1, 2] }, been: ["believer"] };
    expect(odd).toEqual(kept);
  });

  it("finds every story it needs in the deck", () => {
    for (const s of claims.slice(0, 8)) expect(storyOf(BUILT_IN, s.id)).not.toBeNull();
  });
});
