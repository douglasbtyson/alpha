import { describe, expect, it } from "vitest";
import { ahead, easter, occasionOn, tagOn } from "../src/lib/troolies/calendar";
import { seeded } from "../src/lib/stars";
import { BUILT_IN, storiesOf, storyOf } from "../src/lib/troolies/deck";
import { FIRST_DAY, comingUp, dailyFlight, dayAfter, daysBetween, freeFlight, inSeason, known, monthOf, numberTold, spoils, waitsForItsDay, withRematch, type Met } from "../src/lib/troolies/flight";
import type { Run } from "../src/lib/troolies/game";
import { landingLine } from "../src/lib/troolies/landings";
import { billing } from "../src/lib/troolies/lines";
import { tagline } from "../src/lib/troolies/taglines";
import type { Boss, Claim, Story, Trio } from "../src/lib/troolies/types";

const days = Array.from({ length: 3 * 365 }).reduce<string[]>((all) => [...all, dayAfter(all.at(-1)!)], [FIRST_DAY]);
const special = days.filter((d) => occasionOn(d));
const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

describe("the days with a story of their own", () => {
  it("fall on the right date, the ones that move too", () => {
    const on = (year: number) => [...Array(366).keys()].map((i) => new Date(Date.UTC(year, 0, 1 + i, 12)).toISOString().slice(0, 10)).filter((d) => d.startsWith(String(year)) && occasionOn(d)).map((d) => `${d.slice(5)} ${occasionOn(d)!.tag}`);
    expect(on(2027)).toEqual(["02-02 GROUNDHOG DAY", "02-14 SUPER BOWL SUNDAY", "03-14 THE CLOCKS CHANGED", "03-28 EASTER SUNDAY", "04-01 APRIL FOOLS’ DAY", "05-04 STAR WARS DAY", "07-04 THE FOURTH OF JULY", "07-20 ON THIS DAY", "08-08 CAT DAY", "10-30 TONIGHT", "10-31 HALLOWEEN", "11-25 THANKSGIVING", "11-26 BLACK FRIDAY"]);
    expect(on(2028).filter((x) => /SUPER|CLOCKS|EASTER|THANKS|BLACK/.test(x))).toEqual(["02-13 SUPER BOWL SUNDAY", "03-12 THE CLOCKS CHANGED", "04-16 EASTER SUNDAY", "11-23 THANKSGIVING", "11-24 BLACK FRIDAY"]);
    expect([2024, 2025, 2026, 2029, 2030, 2038].map(easter)).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2029-04-01", "2030-04-21", "2038-04-25"]);
    // Easter 2029 is on April 1, which keeps its own.
    expect(occasionOn("2029-04-01")!.tag).toBe("APRIL FOOLS’ DAY");
    // Its two stories take turns.
    expect(new Set([2027, 2028].map((y) => occasionOn(`${y}-04-01`)!.ids[0])).size).toBe(2);
  });
  it("each have one of the deck's stories, and words that fit their places", () => {
    for (const day of special) {
      const { tag, ids, bill, line, lands } = occasionOn(day)!;
      const stories = ids.map((id) => storyOf(BUILT_IN, id));
      expect(stories.every((s) => s && ["claim", "trio", "boss"].includes(s.kind) && inSeason(s as Claim, monthOf(day))), day).toBe(true);
      // (A Big One's name is on the title screen, so it says why it's there.)
      expect(stories.some((s) => s!.kind === "boss"), day).toBe(Boolean(bill));
      expect(tag.length, tag).toBeLessThanOrEqual(18);
      expect((line ?? "").length, line).toBeLessThanOrEqual(33);
      expect((lands ?? "").length, lands).toBeLessThanOrEqual(54);
      expect(`${tag}${line}${lands}`).not.toMatch(/['"—–]/);
    }
  });
  it("say so on the title screen, on the card, and as the flight lands", () => {
    expect(tagline("2027-07-20", 0, false, "Beat 2,100.")).toBe("Yes, they really went.");
    expect(tagline("2027-07-20", 1, false)).not.toBe("Yes, they really went.");
    expect(tagline("2027-02-02", 0, false)).toBe("Didn’t we do this yesterday?");
    expect(tagOn("2027-02-02", "groundhog-coin-flip")).toBe("GROUNDHOG DAY");
    expect([tagOn("2027-02-02", "louvre-password"), tagOn("2027-02-03", "groundhog-coin-flip")]).toEqual([null, null]);
    const boss = storyOf(BUILT_IN, "lost-moon-tapes") as Boss;
    expect(billing(boss, "2027-07-20")).toBe("On this day: ");
    expect(billing({ ...boss, first: boss }, "2027-07-20")).toBe("On this day: ");
    expect(billing(boss, "2027-07-21")).toBe("The Big One: ");
    // (The day before, it's not "Tonight" yet.)
    expect(billing(boss, null)).toBe("The Big One: ");
    const run = { mode: "daily", day: "2027-02-14", stops: [], marks: [{ kind: "claim", ok: false, points: 0, id: "x" }, { kind: "claim", ok: false, points: 0, id: "y" }], starred: [], asked: [], tips: [], lit: [true, false, false] } as unknown as Run;
    expect(landingLine(run, 3)).toBe("Touchdown.");
    expect(landingLine({ ...run, mode: "free" }, 3)).not.toBe("Touchdown.");
  });
  it("are seen coming", () => {
    expect(ahead("2027-11-22", 10)).toEqual([{ ids: ["white-house-raccoon"], inDays: 3 }, { ids: ["black-friday-name"], inDays: 4 }]);
    expect(ahead("2027-11-26", 24)).toEqual([]);
    expect(ahead("2027-12-31", 40).map((x) => x.inDays)).toEqual([33]);
  });
});

describe("a flight on a day with a story of its own", () => {
  /** Somebody who flies every day, going by what they've met. */
  const flown = (() => {
    const met: Record<string, Met> = {};
    return days.map((day, n) => {
      const before = { ...met };
      const flight = withRematch(known(dailyFlight(BUILT_IN, day, null, met), n), BUILT_IN, { met, day, flights: n });
      for (const s of flight) met[s.id] = { n: (met[s.id]?.n ?? 0) + 1, ok: 1, last: day };
      return { day, flight, before };
    });
  })();
  const its = (day: string, flight: readonly Story[]) => flight.filter((s) => tagOn(day, s.id));
  it("has it, once, whatever planet it's on, and not in the weeks before", () => {
    const without: string[] = [];
    for (const { day, flight, before } of flown.filter((f) => occasionOn(f.day))) {
      const own = its(day, flight);
      if (own.length !== 1) without.push(`${day}: ${own.length}`);
      for (const s of own) {
        const last = before[s.id]?.last;
        expect(last ? daysBetween(last, day) : 99, `${s.id} on ${day}`).toBeGreaterThanOrEqual(24);
        expect(["claim", "trio", "boss"]).toContain(s.kind);
        // It's what the day's Troo or Lies open with, or the Big One it ends on.
        if (s.kind === "claim") expect(flight.find((x) => x.kind === "claim")).toBe(s);
        if (s.kind === "boss") expect(flight.at(-1)).toBe(s);
      }
      // Nothing beside it gives it away, there's one of each answer, and it's a whole flight.
      for (const s of own) expect(flight.filter((x) => x !== s && numberTold(x).some((id) => numberTold(s).includes(id))).map((x) => x.id)).toEqual([]);
      // (Counting the one a Smells Fishy or a Tall Tale stands in for.)
      const claims = flight.map((s) => (s.kind === "fishy" || s.kind === "tale" ? s.instead : s)).flatMap((s) => (s?.kind === "claim" ? [s.troo] : []));
      expect(new Set(claims).size, `${day}: ${claims}`).toBe(2);
      expect(flight.length, day).toBeGreaterThanOrEqual(7);
      expect(new Set(flight.map((s) => s.id)).size, day).toBe(flight.length);
    }
    expect(without).toEqual([]);
  });
  it("tells it plain the first time, and another way when it comes back", () => {
    const first = flown.find((f) => f.day === "2027-02-02")!;
    const [phil] = its(first.day, first.flight) as [Claim];
    expect(phil.flipped ?? false).toBe(first.before[phil.id] ? first.before[phil.id]!.n % 2 === 1 : false);
    const met = { "lost-moon-tapes": { n: 1, ok: 1, last: "2027-02-01" } };
    expect((dailyFlight(BUILT_IN, "2027-07-20", null, met).at(-1) as Boss).first).toBeDefined();
    expect((dailyFlight(BUILT_IN, "2027-07-20", null, {}).at(-1) as Boss).first).toBeUndefined();
  });
  it("has the one you haven't had, or had longest ago, on a day with two", () => {
    const on = (met: Record<string, Met>) => its("2027-02-14", dailyFlight(BUILT_IN, "2027-02-14", null, met)).map((s) => s.id);
    const had = (last: string): Met => ({ n: 1, ok: 1, last });
    expect(on({ "halftime-show-pay": had("2027-01-15") })).toEqual(["first-super-bowl"]);
    expect(on({ "first-super-bowl": had("2027-01-15") })).toEqual(["halftime-show-pay"]);
    expect(on({ "halftime-show-pay": had("2027-01-15"), "first-super-bowl": had("2027-01-01") })).toEqual(["first-super-bowl"]);
    expect(on({ "halftime-show-pay": had("2027-02-10"), "first-super-bowl": had("2027-02-09") })).toEqual([]);
  });
  it("is the only place it's told in the weeks before", () => {
    for (const { day, flight } of flown) {
      const soon = new Set(ahead(day, 20).flatMap((x) => x.ids));
      expect(flight.filter((s) => soon.has(s.id)).map((s) => `${s.id} on ${day}`)).toEqual([]);
    }
  });
  it("leaves it out for somebody who had it days ago, or in a Rush that morning", () => {
    const on = (last: string) => its("2027-02-02", dailyFlight(BUILT_IN, "2027-02-02", null, { "groundhog-coin-flip": { n: 1, ok: 1, last } })).length;
    expect([on("2027-01-28"), on("2027-01-19"), on("2027-02-02")]).toEqual([0, 1, 0]);
  });
  it("keeps it from the week's news, and from free flights before", () => {
    const news = { emoji: "", punch: "", story: "", topic: "culture", level: 1, fresh: true, source: { name: "", url: "" } } as const;
    const fresh = {
      claims: [1, 2, 3].map((i): Claim => ({ ...news, kind: "claim", id: `n${i}`, say: "", troo: true })),
      trios: [{ ...news, kind: "trio", id: "nt", title: "", says: [], trick: "madeup" } satisfies Trio],
      bosses: [{ ...(storyOf(BUILT_IN, "oleary-cow") as Boss), id: "nb", again: undefined, fresh: true }],
    };
    for (const day of special.slice(0, 13)) expect(its(day, dailyFlight(BUILT_IN, day, fresh, {})).length, day).toBe(1);
    expect(comingUp(BUILT_IN, "2027-01-30").get("groundhog-coin-flip")).toBe(3);
  });
  /** `n` days before `day`. */
  const before = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  /** Somebody who has met everything, the days' own stories longest ago of all: that's what a Rush and a free flight look for first. */
  const veteran = (day: string): Record<string, Met> => Object.fromEntries(storiesOf(BUILT_IN).map((s, i) => [s.id, { n: 2, ok: 2, last: before(day, special.some((d) => occasionOn(d)!.ids.includes(s.id)) ? 190 : 60 + (i % 90)) }]));
  it("has it to itself for all of the two weeks it has to go unheard", () => {
    for (const day of special.slice(0, 13)) {
      const met = veteran(day);
      const [own] = its(day, dailyFlight(BUILT_IN, day, null, met));
      expect(own, day).toBeDefined();
      for (const n of [13, 8]) {
        const today = before(day, n);
        const soon = comingUp(BUILT_IN, today, met, 14);
        expect(spoils(own!, soon), `${own!.id}, ${n} days before ${day}`).toBe(true);
        for (let seed = 0; seed < 3; seed += 1) expect(freeFlight(BUILT_IN, { met, month: monthOf(today), rand: seeded(seed), soon, today }).map((s) => s.id)).not.toContain(own!.id);
      }
    }
    // Two weeks before, it's anybody's: it has had its rest by then.
    expect(spoils(storyOf(BUILT_IN, "war-of-the-worlds")!, comingUp(BUILT_IN, "2027-10-16", veteran("2027-10-30")))).toBe(false);
  }, 30_000);
  it("has its rematch on its day, too, and not in the weeks before", () => {
    const met = { "white-house-raccoon": { n: 1, ok: 0, last: "2027-11-08" } };
    const on = (day: string) => withRematch(dailyFlight(BUILT_IN, day, null, met), BUILT_IN, { met, day, flights: 20 }).filter((s) => s.id === "white-house-raccoon").length;
    expect(["2027-11-15", "2027-11-22", "2027-11-24", "2027-11-25"].map(on)).toEqual([0, 0, 0, 1]);
  });
  it("keeps its story for it for two weeks: its star in My Sky won't have you fly out and find it", () => {
    for (const day of special.slice(0, 13)) {
      const own = dailyFlight(BUILT_IN, day).find((x) => tagOn(day, x.id))!;
      for (let back = 1, on = dayBefore(day); back <= 20; back += 1, on = dayBefore(on)) {
        const soon = comingUp(BUILT_IN, on);
        expect(waitsForItsDay(own.id, on, soon), `${own.id}, ${back} days before ${day}`).toBe(back < 14);
        // (Any other isn't kept for anything.)
        expect(storiesOf(BUILT_IN).filter((x) => waitsForItsDay(x.id, on, soon)).every((x) => special.some((d) => tagOn(d, x.id)))).toBe(true);
      }
    }
  }, 30_000);
});
