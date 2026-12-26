/**
 * The days of the year with a story of their own (docs/troolies.md): on Groundhog Day the flight has
 * Punxsutawney Phil's, on the Friday after Thanksgiving how Black Friday got its name. Its card says which
 * day it is, where one from the week's news says THIS WEEK. They're the days people in the US know by name; none of
 * them tells a date the story itself doesn't. No React Native imports, so it is unit-tested.
 */

export interface Occasion {
  /** What the day is called on the story's card, or on The Big One in place of its name: 22 letters at most. */
  tag: string;
  /** Its story in the deck. Where there are two they take turns, year by year, and one stands in for the other when that one was only just told. */
  ids: readonly string[];
  /** What goes before a Big One's name on the title screen that day. */
  bill?: string;
  /** The line under the title, for a day that hasn't one yet (`DAY_LINES`, taglines.ts). */
  line?: string;
  /** What's said as the day's flight lands, for a day that hasn't one yet (`DAY_LANDINGS`, landings.ts). */
  lands?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** The `nth` such weekday (0 is Sunday) of a month. */
const nth = (year: number, month: number, weekday: number, count: number): string => {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return `${year}-${pad(month)}-${pad(1 + ((weekday - first + 7) % 7) + (count - 1) * 7)}`;
};
/** Easter Sunday, by the calendar most of the West goes by (the "anonymous Gregorian" sum). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const m = Math.floor((a + 11 * d + 22 * e) / 451);
  const n = d + e - 7 * m + 114;
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}
const next = (day: string): string => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The days themselves, year by year. Where two fall together, the first one here has it. */
const DAYS: readonly (Occasion & { on(year: number): string })[] = [
  { on: (y) => `${y}-02-02`, tag: "GROUNDHOG DAY", ids: ["groundhog-coin-flip"] },
  // (The second Sunday of February since the 2021 season.)
  { on: (y) => nth(y, 2, 0, 2), tag: "SUPER BOWL SUNDAY", ids: ["first-super-bowl", "halftime-show-pay"], line: "Oo is only here for the snacks.", lands: "Touchdown." },
  { on: (y) => nth(y, 3, 0, 2), tag: "THE CLOCKS CHANGED", ids: ["pea-shooter-alarm-clock"], line: "You lost an hour. Oo has it.", lands: "Landed an hour late. Everybody did." },
  { on: (y) => `${y}-04-01`, tag: "APRIL FOOLS’ DAY", ids: ["spaghetti-tree-calls", "gravity-radio-prank"] },
  { on: easter, tag: "EASTER SUNDAY", ids: ["trampoline-bunnies"], line: "The truth is hidden. Go find it.", lands: "That’s the last of them. Check behind the couch." },
  { on: (y) => `${y}-05-04`, tag: "STAR WARS DAY", ids: ["famous-movie-lines"], line: "May the facts be with you.", lands: "Landed. That was no moon." },
  { on: (y) => `${y}-07-04`, tag: "THE FOURTH OF JULY", ids: ["signing-day"] },
  { on: (y) => `${y}-07-20`, tag: "ON THIS DAY", bill: "On this day: ", ids: ["lost-moon-tapes"], line: "Yes, they really went.", lands: "One small step for a logo." },
  { on: (y) => `${y}-08-08`, tag: "CAT DAY", ids: ["cat-captions-1870s"], line: "Oo is more of a cat person.", lands: "Landed. On all fours." },
  { on: (y) => `${y}-10-30`, tag: "TONIGHT", bill: "Tonight: ", ids: ["war-of-the-worlds"], line: "Tonight: Martians. Allegedly.", lands: "Landed. No Martians. We looked." },
  { on: (y) => `${y}-10-31`, tag: "HALLOWEEN", ids: ["ghost-photographer"] },
  { on: (y) => nth(y, 11, 4, 4), tag: "THANKSGIVING", ids: ["white-house-raccoon"], line: "Thankful for the truth. And pie.", lands: "Landed. Stuffed, but with facts." },
  { on: (y) => next(nth(y, 11, 4, 4)), tag: "BLACK FRIDAY", ids: ["black-friday-name"], line: "Today only: facts, 100% off.", lands: "Everything here was free. Bargain." },
];

const years = new Map<number, Map<string, Occasion>>();
/** A year's days, worked out once. */
function yearOf(year: number): Map<string, Occasion> {
  let days = years.get(year);
  if (!days) {
    days = new Map();
    for (const { on, ids, ...rest } of DAYS) {
      const day = on(year);
      const from = year % ids.length;
      if (!days.has(day)) days.set(day, { ...rest, ids: [...ids.slice(from), ...ids.slice(0, from)] });
    }
    years.set(year, days);
  }
  return days;
}

/** What day it is, if it has a story of its own. */
export const occasionOn = (day: string): Occasion | null => yearOf(Number(day.slice(0, 4))).get(day) ?? null;

/** What a story's card is tagged with on a day's flight: the day's name, if it's the day's story. */
export function tagOn(day: string, id: string): string | null {
  const today = occasionOn(day);
  return today?.ids.includes(id) ? today.tag : null;
}

/** The days with a story of their own in the `within` days after this one, each with how many days until then. */
export function ahead(day: string, within: number): { ids: readonly string[]; inDays: number }[] {
  const at = Date.parse(`${day}T12:00:00Z`);
  const year = Number(day.slice(0, 4));
  return [...yearOf(year), ...yearOf(year + 1)].flatMap(([on, { ids }]) => {
    const inDays = Math.round((Date.parse(`${on}T12:00:00Z`) - at) / 86_400_000);
    return inDays > 0 && inDays <= within ? [{ ids, inDays }] : [];
  });
}
