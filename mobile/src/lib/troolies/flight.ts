/**
 * Which stories a flight stops at (docs/troolies.md). The day's flight is the same for everyone
 * with the same stories, worked out from the date alone, so friends can compare; free flights pick
 * stories you haven't seen first, then ones you missed. No React Native imports, so it is unit-tested.
 */
import { seeded } from "../stars";
import { ahead, occasionOn, tagOn } from "./calendar";
import { DAY_PLANETS, EGG_FOR, FISHY_FOR, ROUTE, TALE_ON, TWISTED_FOR, planetOf, planetsSeen, routeOf, stopsOf, weekday, type PlanetId } from "./days";
import { JOKES, asSaid, flipped, jokeOf, secondRound, storiesOf, storyOf, toldAgain, type Joke } from "./deck";
import { toldBy } from "./eggs";
import { asBend, hasBend } from "./bend";
import { asFib, fibsOf } from "./fib";
import { postsOf } from "./fishy";
import { asTale, liesIn, twistOf } from "./tale";
import { TOPIC_IDS } from "./tricks";
import { asTwisted, twistFrom } from "./twisted";
import type { Boss, BossStep, Claim, Deck, Eggs, StopKind, Story, Topic, Trick, Trio } from "./types";

/** The day of the first flight: Christmas Eve 2026. */
export const FIRST_DAY = "2026-12-24";

/** At most this many of the week's new stories in a day's flight, so there's always something for everyone. */
export const FRESH_CLAIMS = 2;

/** A date as the iPhone's own calendar has it: "2026-12-24". */
export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Whole days from `a` to `b` ("2026-12-24" both), whatever the clocks did in between. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** The day after `day`. */
export function dayAfter(day: string): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A day as it's written on today's planet: "DEC 24". */
export const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
/** The same in a sentence: "Dec 24". */
export const dayInText = (day: string) => shortDay(day).replace(/[A-Z]+/, (m) => m[0] + m.slice(1).toLowerCase());

/** Whose flight it is, `day` seen from `today`: "today's", "tomorrow's", "Saturday's" (within the week). */
export function whoseFlight(day: string, today: string): string {
  const n = daysBetween(today, day);
  return n <= 0 ? "today’s" : n === 1 ? "tomorrow’s" : `${WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]}’s`;
}

/** The day's flight number, counting from 1 on the first day. */
export function flightNumber(day: string): number {
  return Math.max(1, daysBetween(FIRST_DAY, day) + 1);
}

/** A shuffled copy, the same every time for the same numbers. */
export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A seed from some text, so each kind of stop has its own order. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The parts of the deck shuffled each on its own, from the second time through on. */
const PARTS = 8;

/**
 * The story at each place in the deal, 0 the first ever dealt: the list in its own order the first time
 * through. Each time after, every eighth of it is in a new order: what flies together is never the same
 * twice, and yet no story comes back until seven eighths of the others have had their turn.
 */
function dealer<T extends { id: string }>(list: readonly T[], salt: string): (place: number) => T {
  const rounds = new Map<number, readonly T[]>([[0, list]]);
  const part = Math.ceil(list.length / PARTS);
  const again = (round: number) => {
    const rand = seeded(seedOf(`${salt}:${round}`));
    return Array.from({ length: PARTS }, (_, i) => shuffled(list.slice(i * part, (i + 1) * part), rand)).flat();
  };
  return (place) => {
    const round = Math.floor(place / list.length);
    // (Worked out once for each time through, not for each story.)
    if (!rounds.has(round)) rounds.set(round, again(round));
    return rounds.get(round)![place % list.length]!;
  };
}

/**
 * `count` stories of the deal, from place `from` on: it goes through the whole list before any comes
 * around again. The first time through, they come in the order the deck has them: it's put together so
 * the best come early and nothing gives away what's next to it (docs/troolies.md), and stories added
 * at its end leave the days already dealt as they were.
 */
export function dealt<T extends { id: string }>(list: readonly T[], from: number, count: number, salt: string): T[] {
  if (!list.length) return [];
  const at = dealer(list, salt);
  const out: T[] = [];
  for (let k = from; k < from + count; k++) {
    let pick = at(k);
    // Where one round meets the next, the same story could come twice in a day: one from much further on, then.
    if (list.length > count) for (let j = k + (list.length >> 1); out.includes(pick); j++) pick = at(j);
    out.push(pick);
  }
  return out;
}

/** How many stops of a kind the flights before day number `n` (0 the first day) had, each on its own planet's route: where in the deal that day's own begin. */
export function stopsBefore(n: number, kind: StopKind): number {
  const first = weekday(FIRST_DAY);
  const inDays = (days: number) => Array.from({ length: days }, (_, i) => stopsOf(DAY_PLANETS[(first + i) % 7]!.id, kind)).reduce((a, b) => a + b, 0);
  return Math.floor(n / 7) * inDays(7) + inDays(n % 7);
}

/** The month a day belongs to, for the stories of a season: once Christmas is over it's January, and nobody wants another Santa story. */
export function monthOf(day: string): number {
  const month = Number(day.slice(5, 7));
  return month === 12 && Number(day.slice(8, 10)) > 25 ? 1 : month;
}

/** Whether a story belongs in this month (`monthOf`). */
export function inSeason(s: { months?: number[] }, month: number): boolean {
  return !s.months || s.months.includes(month);
}

/** Easier ones first. */
const byLevel = (a: Claim, b: Claim) => a.level - b.level;

/** Four claims all with the same answer would give themselves away: the last is swapped for one that isn't (`spare`: where it's taken from, worked out only when it's needed). */
function mixed(claims: Claim[], spare: () => readonly Claim[]): Claim[] {
  if (claims.length < 3 || !claims.every((s) => s.troo === claims[0]!.troo)) return claims;
  const other = spare().find((s) => s.troo !== claims[0]!.troo && !claims.some((c) => c.id === s.id));
  return other ? [...claims.slice(0, -1), other] : claims;
}

/** Open space has no route of its own: the same stops in another order each time, a Troo or Lie first, The Big One last, and never three Troo or Lies in a row. */
export function anyRoute(rand: () => number): readonly StopKind[] {
  const [first, ...rest] = ROUTE;
  for (let i = 0; i < 9; i++) {
    const middle = shuffled(rest.slice(0, -1), rand);
    if (middle[0] !== first || middle[1] !== first) return [first!, ...middle, ROUTE[ROUTE.length - 1]!];
  }
  return ROUTE;
}

/** The stories put into a route's stops, in order. A kind with too few stories leaves its stop out. A Chicken or Egg takes the place of one of them (`EGG_FOR`), which it keeps with it (`instead`), so does a Smells Fishy, of a Troo or Lie, so does a Tall Tale, of the Pop the Lie, or else of a Troo or Lie, and so does a Twisted (`TWISTED_FOR`): never of the week's news or of a story for the time of year. On Venus, where Oo only lies, a Fix the Fib is your turn to. */
export function routed(picks: Record<Exclude<StopKind, "bend" | "tale" | "twisted">, Story[]> & { tale?: Story[]; twisted?: Story[] }, planet: PlanetId | null, route: readonly StopKind[] = routeOf(planet)): Story[] {
  const left: Record<StopKind, Story[]> = { claim: [...picks.claim], fib: [...picks.fib], trio: [...picks.trio], warp: [...picks.warp], guess: [...picks.guess], eggs: [...picks.eggs], boss: [...picks.boss], fishy: [...picks.fishy], bend: [], tale: [], twisted: [] };
  const stops = route
    .map((kind) => left[kind].shift())
    .filter((s): s is Story => Boolean(s))
    .map((s) => (planet === "venus" && s.kind === "fib" ? (asBend(s.of) ?? s) : s));
  const [egg] = left.eggs;
  // (Where there's none of its own, one that has to be there, the star you're after, takes the Pop the Lie's.)
  const at = stops.findIndex((s) => s.kind === (EGG_FOR[planet ?? "open"] ?? "trio"));
  const [post] = left.fishy;
  const [tale] = picks.tale ?? [];
  const [back] = picks.twisted ?? [];
  // (Never what a flight opens with: that's a Troo or Lie.)
  const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [{ i, troo: s.troo, may: i > 0 && !s.fresh && !s.months }] : []));
  /** The Troo or Lie that `s` takes the place of: the `nth` of them, if it may, or else the last that may. */
  const seatFor = (s: Story, nth = -1) => {
    const seats = [claims[nth], ...[...claims].reverse()].filter((c) => c?.may);
    // (One that leaves a troo and a lie among the others, for half of the stories, and two alike for the rest, if there is one: were it always the first, the last Troo or Lie would be whatever the one before it wasn't.)
    const alike = seedOf(s.id) % 2 === 1;
    return (seats.find((c) => new Set(claims.filter((x) => x !== c).map((x) => x.troo)).size > 1 !== alike) ?? seats[0])?.i;
  };
  const seat = post && seatFor(post, FISHY_FOR[planet ?? "open"]);
  const trio = stops.findIndex((s) => s.kind === "trio" && !s.fresh && !s.months);
  const fire = tale && (trio < 0 ? seatFor(tale, 1) : trio);
  const lock = stops.findIndex((s) => planet && s.kind === TWISTED_FOR[planet] && !s.fresh && !s.months);
  const seated: readonly (readonly [Story | undefined, number | undefined])[] = [[egg, at], [post, seat], [tale, fire], [back, lock]];
  return stops.map((s, i) => {
    const [other] = seated.find(([x, on]) => x && on === i) ?? [];
    return other ? ({ ...other, instead: s } as Story) : s;
  });
}

/**
 * The very first flight, picked by hand and the same for everyone, whatever the day dealt: the stories
 * readers laughed at and would retell the most. A true one that's easy to believe and a made-up one that
 * isn't come early, so most people get one right before the frog.
 */
export const FIRST_FLIGHT = ["louvre-password", "wonka-warehouse", "eagle-grabs-toddler", "first-omg-year", "frog-police-officer", "look-closer", "jimothy-raccoon-2026"] as const;

export const firstFlight = (deck: Deck): Story[] => FIRST_FLIGHT.map((id) => storyOf(deck, id)).filter((s): s is Story => s !== null);

/**
 * How many flights you've landed when a flight first has a Fix the Fib, a Smells Fishy or, on Venus, a
 * Your Turn to Lie. (Your second flight has a gold star and a Ballpark that are new already.) These are
 * what players liked best, so nobody waits longer than that for them: whichever the day has comes on
 * your third flight, and the others in the days after it. A Chicken or Egg is something new for the
 * second week, a Twisted for a few days later, and a Tall Tale for the third: that one's about what
 * you've heard by then.
 */
export const FIB_FROM = 2;
export const FISHY_FROM = 2;
export const BEND_FROM = 2;
export const EGGS_FROM = 7;
export const TALE_FROM = 14;
export const TWISTED_FROM = 10;

/** A flight's stops for somebody who has landed `flights`: a kind they're too new for is what it was in place of, or the Troo or Lie its story also is. */
export function known(all: readonly Story[], flights: number): Story[] {
  const straight = flights < TWISTED_FROM ? all.map((s) => (s.kind === "twisted" ? (s.instead ?? s.of) : s)) : all;
  const taleless = flights < TALE_FROM ? straight.map((s) => (s.kind === "tale" ? (s.instead ?? s.of) : s)) : straight;
  const stops = flights < BEND_FROM ? taleless.map((s) => (s.kind === "bend" ? (asFib(s.of) ?? s.of) : s)) : taleless;
  const fishless = flights < FISHY_FROM ? stops.map((s) => (s.kind === "fishy" ? (s.instead ?? s.of) : s)) : stops;
  const eggless = flights < EGGS_FROM ? fishless.map((s) => (s.kind === "eggs" && s.instead ? s.instead : s)) : [...fishless];
  return fibless(eggless, flights) ? eggless.map((s) => (s.kind === "fib" ? s.of : s)) : eggless;
}

/** Whether somebody who has landed `flights` is too new for a Fix the Fib on this flight. (On the one that has the first of them, only one kind is new: with a post aboard, it waits for the next.) */
const fibless = (stops: readonly Story[], flights: number): boolean => flights < FIB_FROM || (flights === FIB_FROM && stops.some((s) => s.kind === "fishy"));

/** Any other flight's stops, for someone who hasn't flown before: the same ones, but opening with a Troo or Lie, which is what the game is, with no Big One but the last, and no Ballpark, Fix the Fib or Chicken or Egg yet: four kinds of stop are enough to take in. */
export function gently(all: readonly Story[]): Story[] {
  const stops = known(all, 0);
  const first = stops.find((s) => s.kind === "claim");
  const rest = stops.filter((s, i) => s !== first && s.kind !== "guess" && (s.kind !== "boss" || i === stops.length - 1));
  return first ? [first, ...rest] : rest;
}

/** What's known about a story you've met: how many times, how many times right, and the last day. */
export interface Met {
  /** 0 for one you've only been told (at the table): it was never yours to answer. */
  n: number;
  ok: number;
  last: string;
  /** The last day you answered it, when you've only been told it since (at the table, or in a Face-Off). */
  got?: string;
  /** The last day it was right, when it has been wrong since. */
  won?: string;
  /** The last day it was a Smells Fishy: its post has been looked over, then, and not only its story told. */
  post?: string;
  /** The last day Oo told it as a Tall Tale, or it was a Twisted. (For one you'd met, that's all that's kept of it: The Big One, or the Troo or Lie, it is comes around as it would have.) */
  tale?: string;
  twisted?: string;
  /** A Troo or Lie, or a Pop the Lie: the last day you heard each of its punch lines, whichever way it was told, at a table or in a Rush too. The next time it's the one you haven't heard for longest. */
  jokes?: Partial<Record<Joke, string>>;
  /** A Pop the Lie: how many times one of its statements was a card of its own in a Rush, and the last day one was. (All that's kept of that, too: the stop itself comes around as it would have.) */
  said?: { n: number; last: string };
}

/** The last day a story was told you as one of those; and whether that's less than so many days ago: you know how it goes. */
const backOn = (m: Met | undefined): string | undefined => m?.tale ?? m?.twisted;
const backWithin = (m: Met | undefined, day: string, days: number): boolean => {
  const back = backOn(m);
  return Boolean(back) && daysBetween(back!, day) < days;
};
/** The last day you were told a story, by Oo at the fire, as a Twisted and a bit at a time in a Rush too. */
export const heardOn = (m: Met): string => [backOn(m), m.said?.last].reduce<string>((last, on) => (on && on > last ? on : last), m.last);

/** The last day you answered a story yourself. */
export const answeredOn = (m: Met): string => m.got ?? m.last;

/** How long until a story you've met may come around in a day's flight as if new: next year's Christmas has this year's stories. */
const AGAIN_DAYS = 200;
/** With nothing new left, one you had fewer days ago than this gives way to the one from longest ago. (The days' flights alone bring none back sooner, so for people who fly every one of them they stay the same.) */
const RESTED = 24;
/** And how many days since you had it are enough for a story whose own day it is (calendar.ts). */
const LATELY = 14;
/** Longer ago than any day; and than any day but that. */
const NEVER = 1e6;
const HARDLY = 1e3;

/** Whether a story is new to you on `day`. (One you were told earlier the same day, in a Rush or on a free flight, isn't, nor one that came back as a tale or a Twisted since. The day's flight itself is kept as it was dealt from its first answer on.) */
export function isNew(s: { id: string }, met: Record<string, Met | undefined>, day: string): boolean {
  const m = met[s.id];
  return !m || m.last > day || daysBetween(heardOn(m), day) > AGAIN_DAYS;
}

/** How many times you'd been told a story before `day`. */
const timesTold = (m: Met | undefined, day: string): number => (m?.n ?? 0) - (m && m.last >= day ? 1 : 0);

/** When you last heard each of its punch lines. (Where that wasn't kept: its own the first time it was told, or with somebody else, and then its other one, turn about.) */
export const jokesOf = (m: Met | undefined): NonNullable<Met["jokes"]> => m?.jokes ?? (!m ? {} : !m.n ? { own: m.last } : { ...(m.n > 1 ? { own: FIRST_DAY, back: FIRST_DAY } : {}), [m.n % 2 ? "own" : "back"]: m.last });

/** A story as it's told on `day`, to somebody who has met what's in `met`: one that has two jokes ends on its telling's own, or on the one for when it comes back if they've gone longer without that. (Told that day already, it's told as it was.) */
export function punched<T extends Story>(s: T, met: Record<string, Met | undefined>, day: string): T {
  const own = jokeOf(s);
  if (!own || own === "back") return s;
  const heard = jokesOf(met[s.id]);
  const { [own]: one = "", back: other = "" } = heard;
  // (Where you've had neither, but have heard its first one, it's the one for when it comes back.)
  return (one >= day || other >= day ? other > one : other <= one && Object.keys(heard).length > 0) ? toldAgain(s) : s;
}

/** A story you've met, as it ended the last time you were told it. */
export const asHeard = <T extends Story>(s: T, m: Met): T => (jokeOf(s) && (jokesOf(m).back ?? "") > (jokesOf(m).own ?? "") ? toldAgain(s) : s);

/** Which stories give each other away: a Ballpark and the one its number comes from, a Chicken or Egg and the two that tell its years, and two Chicken or Eggs with one of those in common. (Worked out once for a deck.) */
const tellers = new WeakMap<Deck, Map<string, Set<string>>>();
function tellersOf(deck: Deck): Map<string, Set<string>> {
  const had = tellers.get(deck);
  if (had) return had;
  /** Everything that tells what a story does, that story included. */
  const same = new Map<string, Set<string>>();
  for (const s of [...deck.warps, ...deck.guesses, ...deck.eggs]) for (const id of numberTold(s).slice(1)) same.set(id, (same.get(id) ?? new Set([id])).add(s.id));
  const of = new Map<string, Set<string>>();
  for (const all of same.values()) for (const a of all) for (const b of all) if (a !== b) of.set(a, (of.get(a) ?? new Set()).add(b));
  tellers.set(deck, of);
  return of;
}

/** Whether a story's number or its years were told you by another fewer than `days` days before `day`. */
export const justTold = (deck: Deck, met: Record<string, Met | undefined>, day: string, days: number) => (s: Story) => [...(tellersOf(deck).get(s.id) ?? [])].some((id) => met[id] && daysBetween(heardOn(met[id]!), day) < days);

/** Stories about the very same thing, though neither tells the other's number. */
const ALIKE: readonly (readonly string[])[] = [
  ["ai-blue-blazer", "ai-vending-machine"],
  ["ben-franklin-odd", "chess-robot", "chess-machine-year"],
];

/**
 * The stories that were told you on `day` already, one way or another: on a flight, in a Rush, by the fire or at a
 * table, by the one whose number it is, or by one about the same thing. Whatever else is played that day
 * has others, for as long as there are any.
 */
export function toldOn(deck: Deck, met: Record<string, Met | undefined>, day: string): ReadonlySet<string> {
  const told = new Set<string>();
  for (const [id, m] of Object.entries(met)) if (m && heardOn(m) >= day) for (const x of [id, ...(tellersOf(deck).get(id) ?? []), ...ALIKE.filter((all) => all.includes(id)).flat()]) told.add(x);
  return told;
}

/** On a day's flight that's fewer than this. (The first time through, nobody has one sooner, so those flights stay the same for everyone.) */
const TOLD = 4;

/** A Big One you've met `times` times: every other time, it's its second round. */
const roundOf = (s: Boss, times: number): Boss => (times % 2 === 1 ? secondRound(s) : s);

/** The days a kind of stop may be one for the time of year, so a flight has one or two at most: every other day a claim, every third day each of the rest. */
const SEASON: Record<StopKind, (n: number) => boolean> = {
  claim: (n) => n % 2 === 0,
  fib: (n) => n % 3 === 0,
  // (Never dealt by itself: `routed`.)
  bend: () => false,
  // (The posts are of no season, nor is what comes back.)
  fishy: () => false,
  tale: () => false,
  twisted: () => false,
  trio: (n) => n % 3 === 0,
  warp: (n) => n % 3 === 1,
  guess: (n) => n % 3 === 1,
  eggs: (n) => n % 3 === 0,
  boss: (n) => n % 3 === 2,
};

/** How many days Oo leaves between a Big One and its tale of it, either way: what one tells, the other asks. And how long until it tells the same one again, for somebody who hasn't met many. The same goes for a story and its Twisted. */
export const TALE_APART = 10;
const TALE_AGAIN = 45;

/** How many days go by before a Chicken or Egg is about something again that another one was about. */
export const EGGS_APART = 10;
/** What's in more than one kind of story: the first selfie and the first one in space, say. */
const KINDS_OF = /selfie|marathon|pigeon|bread/gi;
/** What a Chicken or Egg is about: the stories its two things are from, or what they're called. */
export const thingsIn = (s: Eggs): string[] => [s.first, s.then].flatMap(({ of, name }) => [of ?? name, ...(name.toLowerCase().match(KINDS_OF) ?? [])]);

/** Christmas Eve and Christmas Day, when every kind of stop has one for the season. */
const isChristmas = (day: string) => day.endsWith("-12-24") || day.endsWith("-12-25");

/**
 * The day's flight, along its planet's route. `fresh` is what your troonooz server found this week
 * (possibly nothing), the newest first: up to two of its claims and one of its trios fly along, never
 * one you've already had (`met`), and it ends on a Big One of the week's, if there's one that was found
 * before today. The same goes for the stories that belong to a time of year. And
 * one of the day's own that you've had already, in a Rush or on a free flight, gives way to one you
 * haven't; with none of those left, one you had not long ago gives way to the one from longest ago. A
 * Ballpark never flies with the story its number comes from, nor a Chicken or Egg with one that tells
 * its years, nor does any of them in the first few days after the other, as far as there's one to take
 * its place; and a story that can be told as a Fix the Fib has its day as one, never as a Troo or Lie.
 * A Smells Fishy is of a story you haven't met, or else of one whose post, at least, is new to you.
 * Once every Troo or Lie has had its day, they come around again told the other way around, and so on,
 * every other time; and a Big One you've met comes around with its second round. A few days of the year
 * have a story of their own (calendar.ts): it opens the day's Troo or Lies, or is its Pop the Lie or its last
 * Big One, unless you had it in the two weeks before; it waits for its day, so the day's flights don't use it up.
 * And on three planets Oo tells a Tall Tale (`TALE_ON`): of a Big One you've met, though not in the last days,
 * nor one that's coming up again in the next; the ones it hasn't told you yet first. On the three
 * planets that have neither that nor a lie of your own to tell there's a Twisted (`TWISTED_FOR`), of a story
 * you haven't heard. A Chicken or Egg isn't about anything that one of the last days' was about
 * (`EGGS_APART`).
 */
export function dailyFlight(deck: Deck, day: string, fresh?: Pick<Deck, "claims" | "trios" | "bosses"> | null, met: Record<string, Met | undefined> = {}): Story[] {
  const n = flightNumber(day) - 1;
  const month = monthOf(day);
  const planet = planetOf(day).id;
  /** How many days ago you had a story, and how many times before today. (A Smells Fishy whose post you've never looked over is nearly new, unless its story was told you lately.) */
  const ago = (s: Story) => {
    if (isNew(s, met, day)) return NEVER;
    const since = daysBetween(met[s.id]!.last, day);
    return since + (s.kind === "fishy" && !met[s.id]!.post && since >= RESTED ? HARDLY : 0);
  };
  /** Whether what you had `since` days ago gives way to what you had `longest` ago: to what's new, or nearly, and when it was only just told. */
  const gives = (since: number, longest: number) => longest === NEVER || (longest >= HARDLY && since < HARDLY) || since % HARDLY < RESTED;
  const times = (s: Story) => timesTold(met[s.id], day);
  const told = justTold(deck, met, day, TOLD);
  /** The day's own story, if it has one (of two, the one you haven't had, or had longest ago): for today, it's one for the time of year (`months`), so nothing takes its place. */
  const forToday = occasionOn(day)?.ids ?? [];
  const [ofDay] = forToday.flatMap((id) => storyOf(deck, id) ?? []).filter((s) => !told(s) && ago(s) >= LATELY).sort((a, b) => ago(b) - ago(a));
  const its: Story | undefined = ofDay && { ...(ofDay.kind === "boss" ? roundOf(ofDay, times(ofDay)) : ofDay.kind === "claim" && times(ofDay) % 2 === 1 ? flipped(ofDay) : ofDay), months: [month] };
  const byIts = its ? apartFrom([its]) : () => true;
  const coming = ahead(day, RESTED);
  /** Whether a story waits for its own day: it isn't told in the weeks before, nor anything that gives it away in the last few days. (On the day, it's told as the day's own or not at all.) */
  const waits = (s: Story) => forToday.includes(s.id) || coming.some(({ ids, inDays }) => ids.includes(s.id) || (inDays <= TOLD && numberTold(s).some((id) => ids.includes(id))));
  /** Whether a story was Oo's tale or a Twisted only days ago. (Not on this very flight, which stays as it was dealt.) */
  const justBack = (s: Story) => backOn(met[s.id]) !== day && backWithin(met[s.id], day, TALE_APART);
  const turn = <T extends Story>(list: readonly T[], kind: StopKind, alike: (a: T, b: T) => boolean = () => true, apart: (s: T) => boolean = () => true, again: (s: T) => T = (s) => s): T[] => {
    const fits = (s: T) => apart(s) && byIts(s) && !told(s) && !waits(s) && !justBack(s);
    const always = list.filter((s) => !s.months);
    const from = stopsBefore(n, kind);
    const own = dealt(always, from, stopsOf(planet, kind), kind);
    const picks = [...own];
    const turnOf = isChristmas(day) ? n : Math.floor(n / (kind === "claim" ? 2 : 3));
    const forNow = isChristmas(day) || SEASON[kind](n) ? list.filter((s) => s.months?.includes(month)) : [];
    const season = dealt(forNow, turnOf, forNow.length, `season:${kind}`).find(fits);
    if (season && picks.length && isNew(season, met, day)) picks[picks.length - 1] = season;
    // In place of one you've had: a new one from as far ahead as they go, where a Rush looks first too; and on a topic the day doesn't have yet, if there is one.
    picks.forEach((had, i) => {
      const since = fits(had) ? ago(had) : -1;
      if (since === NEVER) return;
      const at = dealer(always, kind);
      const crowded = (s: T) => picks.some((p, j) => j !== i && p.topic === s.topic);
      let best = had;
      let longest = since;
      let crowds = false;
      for (let k = from + always.length - 1; k > from && (longest < NEVER || crowds); k--) {
        const s = at(k);
        if (picks.includes(s) || !alike(s, had) || !fits(s)) continue;
        const long = ago(s);
        if (long < longest || (long === longest && !(crowds && !crowded(s)))) continue;
        best = s;
        longest = long;
        crowds = crowded(s);
      }
      if (gives(since, longest)) picks[i] = best;
    });
    // The second time through, told the other way around; and so is one that came in for another, if you've had it before.
    return picks.map((s, i) => ((s === own[i] ? Math.floor((from + i) / always.length) : times(s)) % 2 === 1 ? again(s) : s));
  };
  const news = (fresh?.claims ?? []).filter((s) => isNew(s, met, day)).slice(0, FRESH_CLAIMS);
  const own = deck.claims.filter((s) => !s.fib);
  const opens = its?.kind === "claim" ? [its, ...news] : news;
  const claims = mixed([...opens, ...turn(own, "claim", (a, b) => a.troo === b.troo, undefined, flipped).slice(opens.length)], () => {
    // (One you haven't had, if there is one, or else from longest ago.)
    const always = own.filter((s) => !s.months && !waits(s) && !told(s) && !justBack(s));
    const all = dealt(always, n, always.length, "spare").map((s) => ({ s: times(s) % 2 === 1 ? flipped(s) : s, since: ago(s) }));
    return all.sort((a, b) => b.since - a.since).map((x) => x.s);
  });
  const trios = turn(deck.trios, "trio");
  const newTrio = fresh?.trios.find((s) => isNew(s, met, day));
  if (newTrio && trios.length) trios[0] = newTrio;
  if (its?.kind === "trio" && trios.length) trios[0] = its;
  const fibs = turn(fibsOf(deck), "fib");
  const bosses = turn(deck.bosses, "boss").map((s) => roundOf(s, times(s)));
  const bigNews = fresh?.bosses.find((s) => isNew(s, met, day) && (!s.found || s.found < day));
  if (bigNews && bosses.length && !bosses[bosses.length - 1]!.months) bosses[bosses.length - 1] = bigNews;
  if (its?.kind === "boss" && bosses.length) bosses[bosses.length - 1] = its;
  const warps = turn(deck.warps, "warp", undefined, apartFrom([...claims, ...fibs, ...trios, ...bosses]));
  const stories = [...claims, ...fibs, ...trios, ...warps, ...bosses];
  const others = [...stories, ...turn(postsOf(deck), "fishy", undefined, apartFrom(stories))];
  const guesses = turn(deck.guesses, "guess", undefined, apartFrom(others));
  // (Nothing stands in for the day's own story.)
  const lately = new Set(deck.eggs.filter((s) => met[s.id] && met[s.id]!.last < day && daysBetween(met[s.id]!.last, day) < EGGS_APART).flatMap(thingsIn));
  const clear = apartFrom([...others, ...guesses]);
  const eggs = its && its.kind === EGG_FOR[planet] ? [] : turn(deck.eggs, "eggs", undefined, (s) => clear(s) && !thingsIn(s).some((x) => lately.has(x)));
  /** The stories the next days' flights have of a kind, when nothing takes their place. */
  const nextOnes = (list: readonly Story[], kind: StopKind): string[] => {
    const always = list.filter((s) => !s.months);
    if (!always.length) return [];
    const at = dealer(always, kind);
    const [from, to] = [n, n + TALE_APART].map((k) => stopsBefore(k, kind));
    return Array.from({ length: to! - from! }, (_, i) => at(from! + i).id);
  };
  /** Of stories you've met, the one that may come back: not one you were told in the last days, nor one that's `coming` up in the next; one that hasn't come back yet, or else longest ago, and of those the one you were told the longest ago. */
  const backFrom = <T extends Story>(list: readonly T[], coming: ReadonlySet<string>): T | undefined => {
    const apart = apartFrom([...others, ...guesses, ...eggs]);
    const long = (on: string | undefined, days: number) => !on || daysBetween(on, day) >= days;
    const [best] = list
      .filter((s) => met[s.id] && long(met[s.id]!.last, TALE_APART) && long(backOn(met[s.id]), TALE_AGAIN) && !coming.has(s.id) && !waits(s) && !told(s) && apart(s))
      .map((s) => ({ s, last: `${backOn(met[s.id]) ?? ""} ${met[s.id]!.last}` }))
      .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0));
    return best?.s;
  };
  /** What Oo tells by the fire. */
  const tales = (): Story[] => {
    const best = backFrom(deck.bosses.filter((s) => s.tale), new Set(nextOnes(deck.bosses, "boss")));
    const had = Object.values(met).filter((m) => m?.tale && m.tale < day).length;
    const lies = liesIn(had, stopsBefore(n, "tale"), (fortnight) => seeded(seedOf(`tales:${fortnight}`))());
    const tale = best && asTale(best, twistOf(lies, seeded(seedOf(`${day}:${best.id}`))));
    return tale ? [tale] : [];
  };
  /**
   * What comes twisted: a story you haven't heard, or there'd be nothing to find out. The day's own Fix the
   * Fib, where it takes its seat; or else a Troo or Lie from as far ahead as they go. When there are none of
   * those left, it's one you were told the longest ago.
   */
  const twisted = (): Story[] => {
    const [fib] = TWISTED_FOR[planet] === "fib" ? fibs : [];
    // (Not one that's on one of the next flights, or on this very one, as anything else.)
    const coming = new Set([...[...claims, ...fibs].map((s) => s.id), ...nextOnes(own, "claim"), ...nextOnes(fibsOf(deck), "fib"), ...nextOnes(postsOf(deck), "fishy")]);
    const always = own.filter((s) => !s.months);
    const apart = apartFrom([...others, ...guesses, ...eggs]);
    const farthest = () =>
      dealt(always, stopsBefore(n, "claim"), always.length, "claim")
        .reverse()
        .find((s) => hasBend(s) && isNew(s, met, day) && !coming.has(s.id) && !waits(s) && !told(s) && apart(s));
    const story = fib && isNew(fib, met, day) ? fib.of : (farthest() ?? backFrom(deck.claims.filter((s) => hasBend(s) && !s.months), coming));
    const twist = story && asTwisted(story, twistFrom(seeded(seedOf(`${day}:${story.id}`))()));
    return twist ? [twist] : [];
  };
  return routed(
    {
      // The day's own story opens the flight, and then the week's news; the rest get harder.
      claim: [...claims.filter((s) => s === its), ...claims.filter((s) => s.fresh).sort(byLevel), ...claims.filter((s) => s !== its && !s.fresh).sort(byLevel)],
      fib: fibs,
      trio: trios,
      warp: warps,
      guess: guesses,
      eggs,
      boss: bosses,
      fishy: others.filter((s) => s.kind === "fishy"),
      tale: TALE_ON.has(planet) ? tales() : [],
      twisted: TWISTED_FOR[planet] ? twisted() : [],
    },
    planet,
  );
}

/** Whether a story gives none of these away, nor any of them it: a Time Warp's year, a Ballpark's number, a Chicken or Egg's two years. */
const apartFrom = (others: readonly Story[]) => {
  const told = new Set(others.flatMap(numberTold));
  return (s: Story) => !numberTold(s).some((id) => told.has(id));
};

/** How many days' flights, today's included, a free flight and a Rush stay clear of, so they never spoil them. */
export const AHEAD = 7;
/** And how many they leave alone while there's anything else you haven't had. */
export const KEEP = 21;

const NO_STEP: BossStep = { ask: "", options: ["", ""], right: 0, because: "" };

/** What the week's news may have become by a later day: none of it, or all a flight can take, true or not. */
const NEWS_BY_THEN = [null, true, false].map((troo) => {
  if (troo === null) return null;
  const story = { emoji: "", punch: "", story: "", topic: "culture", level: 1, fresh: true, source: { name: "", url: "" } } as const;
  return {
    claims: Array.from({ length: FRESH_CLAIMS }, (_, i): Claim => ({ ...story, kind: "claim", id: `news-${i}`, say: "", troo })),
    trios: [{ ...story, kind: "trio", id: "news-trio", title: "", says: [], trick: "madeup" } satisfies Trio],
    bosses: [{ ...story, kind: "boss", id: "news-boss", title: "", intro: "", steps: [NO_STEP, NO_STEP, NO_STEP], dare: { at: 0, ask: "" } } satisfies Boss],
  };
});

/**
 * Which of the next days' flights is sure to have a story, after today's; null when none is. The first
 * claims, the first trio and the last Big One of a day may yet give way to the week's news, so those
 * aren't promised; and neither is a Smells Fishy, a Tall Tale or a Twisted, which isn't one for everybody.
 * (But for a Twisted of the story whose seat it has: that's told one way or the other.)
 */
export function fliesOn(deck: Deck, id: string, today: string, met: Record<string, Met | undefined> = {}): string | null {
  let day = today;
  const flown = { ...met };
  const fly = (on: string) => dailyFlight(deck, on, null, flown).forEach((s) => (flown[s.id] = { n: 1, ok: 1, last: on }));
  for (let i = 1; i < AHEAD; i++) {
    fly(day);
    day = dayAfter(day);
    const on = day;
    // (By then you may have had some of the others on it, or none, or all that the days until then have.)
    if ([met, {}, flown].every((known) => NEWS_BY_THEN.every((news) => dailyFlight(deck, on, news, known).some((s) => s.id === id && s.kind !== "fishy" && s.kind !== "tale" && (s.kind !== "twisted" || s.instead?.id === id))))) return day;
  }
  return null;
}

/** Whether a story is kept for a day of its own (calendar.ts), up to two weeks from now, as `comingUp` has it (`soon`): it has to be new to you by then, so there's no flying out to find it. */
export const waitsForItsDay = (id: string, today: string, soon: ReadonlyMap<string, number>): boolean => (soon.get(id) ?? KEEP) < AHEAD && ahead(today, LATELY - 1).some(({ ids }) => ids.includes(id));

/** The day whose flight comes after the one of `flown`: the next, or today's when that one was landed later. */
export const nextFlight = (flown: string, today: string) => (dayAfter(flown) < today ? today : dayAfter(flown));

/** The stories of today's flight and the ones coming up, each with how many days until it flies; for a Ballpark or a Time Warp, the story that tells its number too, for a Chicken or Egg the one it's in place of and, for the next week, the two that tell its years, and for a Smells Fishy, a Tall Tale or a Twisted the one it's in place of too. A story whose own day it is (calendar.ts) is needed unheard for two weeks by then, so all that time it counts as one of the next week's. */
export function comingUp(deck: Deck, day: string, met: Record<string, Met | undefined> = {}, days: number = KEEP): Map<string, number> {
  const soon = new Map<string, number>();
  let on = day;
  for (let i = 0; i < days; i++, on = dayAfter(on)) {
    for (const s of dailyFlight(deck, on, null, met)) {
      const ids = s.kind === "eggs" ? [...(i < AHEAD ? numberTold(s) : [s.id]), ...(s.instead ? numberTold(s.instead) : [])] : s.kind === "fishy" || s.kind === "tale" || s.kind === "twisted" ? [s.id, ...(s.instead ? numberTold(s.instead) : [])] : numberTold(s);
      for (const id of ids) if (!soon.has(id)) soon.set(id, i < LATELY && tagOn(on, id) ? Math.min(i, AHEAD - 1) : i);
    }
  }
  return soon;
}

/** What free flights and Rushes go by. */
export interface Picking {
  met: Record<string, Met | undefined>;
  month: number;
  rand(): number;
  /** The stories coming up in the days' flights, and how soon (`comingUp`): none of the next week's is taken, and those after it only when there's nothing else new. */
  soon?: ReadonlyMap<string, number>;
  /** What day it is, so that what you've had lately is left alone for a while. */
  today?: string;
  /** What you've been told today already (`toldOn`): the last to be picked. */
  had?: ReadonlySet<string>;
}

/** A story, and the one its number comes from, if it's a Ballpark or a Time Warp, or the two that tell a Chicken or Egg's years: having one gives the other away. */
export const numberTold = (s: Story): string[] => (s.kind === "eggs" ? [s.id, ...toldBy(s)] : (s.kind === "guess" || s.kind === "warp") && s.of ? [s.id, s.of] : [s.id]);

export const spoils = (s: Story, soon: Picking["soon"]) => numberTold(s).some((id) => (soon?.get(id) ?? AHEAD) < AHEAD);

/** How many days a story that got you is left alone, before it goes ahead of the others you've met. */
const SORE = 7;

/**
 * `list` in the order to play it: stories you haven't met first (those still to come in the days'
 * flights after the others, the furthest off first), then ones you got wrong last time or more often
 * than not, unless that was only days ago (`today`), then the rest, those you heard the longest ago
 * first; and what you've been told today already (`had`) after all of them. Shuffled within each group.
 */
export function inPlayOrder<T extends { id: string }>(list: readonly T[], { met, rand, soon, today, had }: Pick<Picking, "met" | "rand" | "soon" | "today" | "had">): T[] {
  const group = (s: T) => {
    if (had?.has(s.id)) return 4;
    const m = met[s.id];
    if (!m) return soon?.has(s.id) ? 1 : 0;
    return m.n && m.ok * 2 <= m.n && !(today && daysBetween(m.last, today) < SORE) ? 2 : 3;
  };
  const within = [() => 0, (a: T, b: T) => soon!.get(b.id)! - soon!.get(a.id)!, () => 0, (a: T, b: T) => (heardOn(met[a.id]!) < heardOn(met[b.id]!) ? -1 : heardOn(met[a.id]!) > heardOn(met[b.id]!) ? 1 : 0), () => 0];
  return shuffled(list, rand).sort((a, b) => group(a) - group(b) || within[group(a)]!(a, b));
}

/** One you've met, told the other way around about every other time: it's knowing the story that counts then, not remembering a button. */
const retold = (s: Claim, { met, rand }: Pick<Picking, "met" | "rand">): Claim => (met[s.id] && rand() < 0.5 ? flipped(s) : s);

/** Whether a story has a rematch coming on `day`: it fooled you on another day, every time so far. */
export const isRematch = (m: Met | undefined, day: string) => Boolean(m && m.n && m.ok === 0 && m.last < day);

/** When you last met a story, for one that's back: "yesterday", "on Dec 28". */
export function lastTime(last: string, today: string): string {
  const n = daysBetween(last, today);
  return n <= 0 ? "earlier today" : n === 1 ? "yesterday" : `on ${dayInText(last)}`;
}

/** How many flights you've landed when a day's flight first has a rematch on it, and how many days it leaves a story alone before that. */
export const REMATCH_FROM = 4;
const REMATCH_AFTER = 3;

/**
 * A day's stops, with a rematch among them if there's one due: the story that fooled you longest ago,
 * and every time so far, as a Troo or Lie. Nothing says so until you've answered, and it's told whichever
 * way has the answer of the one whose seat it takes, so about half of them are turned around: it's the
 * story you need to have kept, not which button it was. (Said beforehand, "This one got you" was as good
 * as the answer.) The one it takes the place of stays new to you, for another day. It never takes the last
 * Troo or Lie's seat, nor that of the week's news or of a story for the time of year; one whose own
 * day is coming (calendar.ts) has its rematch then; and one that was a Twisted only just now waits.
 */
export function withRematch(dealt: readonly Story[], deck: Deck, { met, day, flights }: { met: Record<string, Met | undefined>; day: string; flights: number }): Story[] {
  if (flights < REMATCH_FROM) return [...dealt];
  const aboard = new Set(dealt.flatMap(numberTold));
  const since = (s: Claim) => met[s.id]!.last;
  const waits = ahead(day, RESTED).flatMap(({ ids }) => ids);
  const due = deck.claims.filter((s) => isRematch(met[s.id], day) && daysBetween(since(s), day) >= REMATCH_AFTER && !backWithin(met[s.id], day, TALE_APART) && inSeason(s, monthOf(day)) && !aboard.has(s.id) && !waits.includes(s.id)).sort((a, b) => (since(a) < since(b) ? -1 : since(a) > since(b) ? 1 : 0));
  const [again] = due;
  const seats = dealt.flatMap((s, i) => (s.kind === "claim" ? [{ s, i }] : [])).slice(0, -1).filter(({ s }) => !s.fresh && !s.months);
  // (Another seat from day to day, so where it sits doesn't say so either.)
  const seat = again && seats[seedOf(`${day}${again.id}`) % seats.length];
  if (!seat) return [...dealt];
  const told = again.troo === seat.s.troo ? again : flipped(again);
  // (One that has no other telling could leave only troos, or only lies.)
  const stops = dealt.map((s, i) => (i === seat.i ? told : s));
  return new Set(stops.flatMap((s) => (s.kind === "claim" ? [s.troo] : []))).size > 1 ? stops : [...dealt];
}

/** Whether a story may be told again, or for the first time: a Big One from the week's news has no second round, so it's flown once. */
const comesBack = (s: Story, met: Picking["met"]) => s.kind !== "boss" || Boolean(s.again) || !met[s.id];

/** Whether it's a story that was told by the fire, or was a Twisted, only days ago. */
const cameBack = (s: Story, { met, today }: Pick<Picking, "met" | "today">) => Boolean(today) && backWithin(met[s.id], today!, AHEAD);

/** Whether a story isn't one you've had in the last few weeks; a week will do for a Smells Fishy whose post you've never looked over. */
const rested = (s: Story, { met, today }: Pick<Picking, "met" | "today">) => {
  const m = met[s.id];
  return !m || !today || daysBetween(m.last, today) >= (s.kind === "fishy" && !m.post ? AHEAD : RESTED);
};

/** Where a free flight goes: back to a planet you've flown on its day, or into open space (null). Not where the `last` one went, if there's somewhere else. */
export function freePlanet(days: Record<string, unknown>, rand: () => number, last?: PlanetId | null): PlanetId | null {
  const all = [null, ...planetsSeen(days)].filter((p) => p !== last);
  return all[Math.floor(rand() * all.length)] ?? null;
}

/**
 * A free flight, along the route of `planet` (in open space, the stops come in any order), with stories you haven't met first. With `day`, it opens
 * with a rematch: the claim that fooled you longest ago and hasn't been won back. `hidden`: a story
 * you're after, which is on it whatever else is, somewhere along the way: never the first of its kind
 * if there's another. A story told as a Fix the Fib is only a Troo or Lie here once you've met it. A
 * Ballpark isn't back within a week, nor does a Big One come within one of Oo's tale of it. And it has a
 * Chicken or Egg, and a Smells Fishy, only when there's one that's new to you, or that you haven't had for
 * weeks. A Tall Tale is for the days' own flights.
 */
export function freeFlight(deck: Deck, { planet = null, day, hidden, ...how }: Picking & { planet?: PlanetId | null; day?: string; hidden?: Story }): Story[] {
  const { met, month, rand, soon, today } = how;
  const aboard = new Set(hidden ? numberTold(hidden) : []);
  const told = today ? justTold(deck, met, today, AHEAD) : () => false;
  const since = (on: string | undefined) => (today && on ? daysBetween(on, today) : AHEAD);
  const lately = (s: Story) => told(s) || (s.kind === "guess" && since(met[s.id]?.last) < AHEAD) || cameBack(s, how);
  const open = <T extends Story>(list: readonly T[]) => list.filter((s) => inSeason(s, month) && !spoils(s, soon) && (s === hidden || !numberTold(s).some((id) => aboard.has(id))));
  const free = <T extends Story>(list: readonly T[]) => open(list).filter((s) => s === hidden || !lately(s));
  const pick = <T extends Story>(list: readonly T[], kind: StopKind): T[] => {
    const need = stopsOf(planet, kind);
    const ok = [free(list), open(list)].find((some) => some.length >= need) ?? list;
    const picks = inPlayOrder(ok, how).slice(0, need);
    return hidden?.kind === kind ? [hidden as T, ...picks.filter((s) => s.id !== hidden.id)].slice(0, Math.max(1, picks.length)) : picks;
  };
  const bosses = deck.bosses.filter((s) => comesBack(s, met));
  const some = deck.claims.filter((s) => !s.fib || met[s.id] || s === hidden);
  const [fooled] = day ? free(deck.claims).filter((s) => isRematch(met[s.id], day)).sort((a, b) => (met[a.id]!.last < met[b.id]!.last ? -1 : 1)) : [];
  const again = fooled && retold(fooled, how);
  const picked = pick(some, "claim").map((s) => (s === hidden ? s : retold(s, how)));
  const claims = mixed(again ? [again, ...picked.filter((s) => s.id !== again.id)].slice(0, picked.length) : picked, () => inPlayOrder(free(some), how)).sort((a, b) => Number(b === again) - Number(a === again) || byLevel(a, b));
  const tucked = <T extends Story>(list: T[]): T[] => {
    const rest = list.filter((s) => s !== hidden);
    if (rest.length === list.length || !rest.length) return list;
    rest.splice(1 + Math.floor(rand() * rest.length), 0, hidden as T);
    return rest;
  };
  const fib = pick(fibsOf(deck).filter((s) => !claims.some((c) => c.id === s.id)), "fib");
  const plain = { claim: tucked(claims), fib, trio: tucked(pick(deck.trios, "trio")), boss: pick(bosses, "boss").map((s) => roundOf(s, met[s.id]?.n ?? 0)) };
  const stories = { ...plain, warp: pick(deck.warps.filter(apartFrom(Object.values(plain).flat())), "warp") };
  // (Never in place of the story you're after.)
  const fishy = hidden?.kind === "claim" ? [] : pick(free(postsOf(deck)).filter((s) => rested(s, how)).filter(apartFrom(Object.values(stories).flat())), "fishy");
  const rest = { ...stories, fishy };
  const guess = pick(deck.guesses.filter(apartFrom(Object.values(rest).flat())), "guess");
  // (Never in place of the story you're after.)
  const eggs = pick(free(deck.eggs).filter((s) => rested(s, how)).filter(apartFrom([...Object.values(rest).flat(), ...guess])), "eggs");
  // (The one you're after is there however new you are to its kind.)
  return routed({ ...rest, guess, eggs: hidden?.kind === EGG_FOR[planet ?? "open"] ? [] : eggs }, planet, planet ? undefined : anyRoute(rand)).map((s) => (hidden && s.id === hidden.id && s.kind === "eggs" ? hidden : s));
}

/** On its way to a corner of the sky, a flight keeps this many Troo or Lies at least (the star and Oo's help go on them), and has at most this many of any other kind. */
const TURNED = { claims: 2, others: 2 };

/**
 * A flight's stops turned toward one corner of the sky (`topic`). What's new to you there goes first: to
 * a stop of its own kind, and then, where there's none left, to any that isn't new, whatever kind that
 * was ("4 new", it said, so it's up to the flight to bring them). The rest become stories about it that
 * you've met, of the same kind each; where there's none of those either, a stop stays as it is. A Troo or
 * Lie becomes one with the same answer where it can, so the flight stays as mixed as it was dealt, and a
 * Fix the Fib becomes one too when there's no other fib to fix there. `flights`: how many you've landed (`known`).
 */
export function steered(stops: readonly Story[], deck: Deck, topic: Topic, how: Picking, flights = Infinity): Story[] {
  let out = [...stops];
  const isFresh = (s: Story) => s.topic === topic && !how.met[s.id];
  const clash = (a: Story, b: Story) => numberTold(a).some((id) => numberTold(b).includes(id));
  // (What's new there has been promised, so it comes even when its number was told only days ago.)
  const told = how.today ? justTold(deck, how.met, how.today, AHEAD) : () => false;
  const all = inPlayOrder([...storiesOf(deck), ...fibsOf(deck), ...postsOf(deck)].filter((s) => inSeason(s, how.month) && comesBack(s, how.met) && !cameBack(s, how) && !spoils(s, how.soon) && (!how.met[s.id] || !told(s)) && ((s.kind !== "eggs" && s.kind !== "fishy") || rested(s, how))), how);
  let left = all.filter((x) => x.topic === topic && !stops.some((s) => isFresh(s) && clash(s, x)));
  /** The stops with `x` at stop `i`. Any that would give it away, or that it would, makes way for another of its kind if it `may`; null where that can't be. */
  const withIt = (x: Story, i: number, may: boolean): Story[] | null => {
    const next = out.map((s, j) => (j === i ? x : s));
    for (let j = 0; j < next.length; j++) {
      const s = next[j]!;
      if (j === i || !clash(s, x)) continue;
      const other = may && !isFresh(s) ? all.find((y) => y.kind === s.kind && !next.some((z, k) => k !== j && clash(y, z))) : undefined;
      if (!other) return null;
      next[j] = other;
    }
    return next;
  };
  const put = (x: Story, next: Story[]) => {
    out = next;
    left = left.filter((y) => !clash(x, y));
  };
  // (The Ballpark first: the story its number comes from is then left out of the rest. Then the fib: there are fewer to choose from. A Chicken or Egg last: it leaves two out.)
  const early = (s: Story) => (s.kind === "guess" ? 0 : s.kind === "fib" ? 1 : s.kind === "eggs" ? 3 : 2);
  const order = stops.map((_s, i) => i).sort((a, b) => early(stops[a]!) - early(stops[b]!));
  /** Each stop that isn't `fine` becomes one of the same kind: a story that's new there, or any about it. */
  const turn = (fine: (s: Story) => boolean, fresh: boolean) => {
    for (const i of order) {
      const s = out[i]!;
      if (fine(s)) continue;
      const kinds = (s.kind === "fib" ? (["fib", "claim"] as const) : [s.kind]).map((k) => left.flatMap((x) => (x.kind === k && (!fresh || isFresh(x)) ? [{ x, next: withIt(x, i, fresh) }] : [])).filter((o) => o.next));
      const of = kinds.find((list) => list.length) ?? [];
      const one = of.find(({ x }) => x.kind === "claim" && s.kind === "claim" && x.troo === s.troo) ?? of[0];
      if (one) put(one.x, one.next!);
    }
  };
  turn(isFresh, true);
  // What's new there and found no stop of its kind.
  const many = (kind: StopKind) => out.filter((s) => s.kind === kind).length;
  for (const x of left.filter(isFresh)) {
    const claim = x.kind === "claim";
    // (Not as a Smells Fishy: that story is a Troo or Lie too.)
    if (!left.includes(x) || x.kind === "boss" || x.kind === "fishy" || (x.kind === "eggs" && flights < EGGS_FROM) || (x.kind === "fib" && fibless(out, flights)) || (!claim && many(x.kind) >= TURNED.others)) continue;
    const spots = out.flatMap((y, i) => {
      if (isFresh(y) || y.kind === "boss") return [];
      // (Not as the first stop, nor next to another of its kind, nor for one Troo or Lie too many.)
      if (!claim && (i === 0 || out[i - 1]!.kind === x.kind || out[i + 1]?.kind === x.kind || (y.kind === "claim" && many("claim") <= TURNED.claims))) return [];
      const next = withIt(x, i, true);
      return next ? [{ i, next, ours: y.topic === topic }] : [];
    });
    // (In place of something else entirely, or else of one about it that you've met.)
    const at = spots.find((s) => !s.ours) ?? spots[0];
    if (at) put(x, at.next);
  }
  turn((s) => s.topic === topic, false);
  return evened(out, how).map((s) => (s.kind === "boss" ? roundOf(s, how.met[s.id]?.n ?? 0) : s));
}

/** A corner of the sky can have little but lies left (Pictures has ten, and three that are true): of three Troo or Lies or more with the same answer, and none with the other, about half are told the other way around. */
function evened(stops: readonly Story[], { rand }: Picking): Story[] {
  const claims = stops.filter((s): s is Claim => s.kind === "claim");
  if (claims.length < 3 || claims.some((s) => s.troo !== claims[0]!.troo)) return [...stops];
  const turned = new Set(shuffled(claims, rand).slice(0, Math.floor(claims.length / 2)));
  // (One that was dealt the other way around already goes back to how it was first told.)
  return stops.map((s) => (s.kind === "claim" && turned.has(s) ? (s.flipped ?? flipped(s)) : s));
}

/** This many stories that fooled you, and there's a flight made of them. */
export const PAYBACK_FROM = 4;
/** What a payback flight has, stop by stop: one of the kind if one of those fooled you, or else a Troo or Lie that did, or else anything that did, though never two of a kind but those in a row. (The Big One comes after.) */
const PAYBACK: readonly StopKind[] = ["claim", "warp", "claim", "trio", "claim", "guess", "claim"];

/** The stories that fooled you, every time so far, that long ago enough to have slept on it, the oldest first. (A story told as a Fix the Fib is a Troo or Lie here; none is one the next flights have.) */
export function fooledYou(deck: Deck, { met, month, today, soon, had }: Picking): Story[] {
  if (!today) return [];
  const since = (s: Story) => met[s.id]!.last;
  return storiesOf(deck)
    .filter((s) => isRematch(met[s.id], today) && inSeason(s, month) && comesBack(s, met) && !cameBack(s, { met, today }) && !spoils(s, soon) && !had?.has(s.id))
    .sort((a, b) => (since(a) < since(b) ? -1 : since(a) > since(b) ? 1 : 0));
}

/**
 * A flight to get even on: up to seven of the stories that fooled you, and then a Big One that did, or
 * if none has, one from weeks ago for its other round. A Troo or Lie is told either way around, so it's no use only knowing that it got you: you
 * need to have kept the story. Null while there aren't enough of them (`PAYBACK_FROM`, not counting the Big One).
 */
export function payback(deck: Deck, how: Picking): Story[] | null {
  const due = fooledYou(deck, how);
  const [lost] = due.filter((s) => s.kind === "boss");
  const bosses = deck.bosses.filter((s) => comesBack(s, how.met) && inSeason(s, how.month) && !cameBack(s, how) && !spoils(s, how.soon));
  const back = bosses.filter((s) => how.met[s.id] && rested(s, how));
  const boss = lost ?? inPlayOrder(back.length ? back : bosses, how)[0];
  if (!boss) return null;
  let out: Story[] = [];
  /** The next one there is, of those kinds; nothing that gives away one that's already on it, or that one of them would. */
  const next = (on: readonly Story[], some: (kind: StopKind) => boolean) => due.find((s) => some(s.kind) && apartFrom([...on, boss])(s));
  for (const kind of PAYBACK) {
    const last = out.at(-1)?.kind;
    const s = next(out, (k) => k === kind && (k === "claim" || k !== last)) ?? next(out, (k) => k === "claim") ?? next(out, (k) => k !== "boss" && k !== last);
    if (s) out.push(s);
  }
  // With only a few, and most of them of a kind, it can take another order to seat enough of them.
  const kinds = [...new Set(due.map((s) => s.kind))].filter((k) => k !== "boss");
  const longest = (on: Story[]): Story[] =>
    on.length === PAYBACK.length
      ? on
      : kinds
          .filter((kind) => kind === "claim" || kind !== on.at(-1)?.kind)
          .flatMap((kind) => next(on, (k) => k === kind) ?? [])
          .reduce<Story[]>((best, s) => (best.length === PAYBACK.length ? best : [best, longest([...on, s])].sort((a, b) => b.length - a.length)[0]!), on);
  if (out.length < PAYBACK_FROM) out = longest([]);
  /** And when the oldest of a kind gives all the others away, any of them, until there are enough. */
  const enough = (on: Story[]): Story[] | undefined =>
    on.length === PAYBACK_FROM
      ? on
      : due
          .filter((s) => s.kind !== "boss" && (s.kind === "claim" || s.kind !== on.at(-1)?.kind) && apartFrom([...on, boss])(s))
          .reduce<Story[] | undefined>((found, s) => found ?? enough([...on, s]), undefined);
  if (out.length < PAYBACK_FROM) out = enough([]) ?? [];
  if (!out.length) return null;
  return [...evened(out.map((s) => (s.kind === "claim" ? retold(s, how) : s)), how), roundOf(boss, how.met[boss.id]?.n ?? 0)] as Story[];
}

/** For each topic, how many stories are still new to you: `now`, those a free flight there could have, and `later`, those that wait for one of the next week's flights or for their season. */
export type Untold = Record<Topic, { now: number; later: number }>;
export function untoldOf(deck: Deck, { met, month, soon }: Pick<Picking, "met" | "month" | "soon">): Untold {
  const n = Object.fromEntries(TOPIC_IDS.map((t) => [t, { now: 0, later: 0 }])) as Untold;
  for (const s of storiesOf(deck)) if (!met[s.id]) n[s.topic][inSeason(s, month) && !spoils(s, soon) ? "now" : "later"]++;
  return n;
}

/** A lie of one kind to go after, for the look it earns: one you haven't met if there's one left, and none that's on the next week's flights. Null when there's none. */
export function quarry(deck: Deck, trick: Trick, how: Picking): Claim | Trio | null {
  // (Some of the lies people tell are in the deck as the truth, with the lie as their other telling.)
  const claims = deck.claims.map((s) => (s.flip?.trick === trick ? flipped(s) : s));
  const of = [...claims, ...deck.trios].filter((s) => s.trick === trick && inSeason(s, how.month) && !spoils(s, how.soon));
  return inPlayOrder<Claim | Trio>(of, how)[0] ?? null;
}

/** In a Rush, one claim in this many is new to you, as long as there are enough others that are due. */
export const RUSH_NEW = 4;
/** How many days after you last heard a story it's due again in a Rush: one that fooled you, and one you got right. (Any sooner there's nothing to guess, whichever way it's told. Until some are, as in somebody's first days, they're all new.) */
export const RUSH_RESTED = { fooled: 3, right: 5 };
/** The joke of a Troo or Lie you haven't heard for longest, and when that was ("" for never). */
const nextJoke = (s: Claim, m: Met): [Joke, string] => {
  const heard = jokesOf(m);
  return JOKES.filter((j) => (j === "back" ? s.back : j === "turned" ? s.flip?.punch : true)).map((j): [Joke, string] => [j, heard[j] ?? ""]).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))[0]!;
};
/** The card a Pop the Lie you've had has for a Rush: its three statements take turns, from another one on for each. */
const saidNext = (t: Trio, m: Met | undefined): Claim[] => {
  const s = m?.n ? asSaid(t, (seedOf(t.id) + (m.said?.n ?? 0)) % t.says.length) : null;
  return s ? [s] : [];
};

/**
 * The claims for a Rush: short ones, and as far as any are due, ones you've met, with one of the
 * three statements of each Pop the Lie you've had among them, which has a joke you don't know. It's about how much
 * of them stuck, and so it doesn't use up the stories the flights live on: only one in four is new. Of
 * those you've met, the ones that fooled you come first, then the ones from longest ago, and about half
 * of them are told the other way around. With nothing due yet they're all new, a few easy ones first. Each has the
 * joke of its own you haven't heard for longest, and those that have none but what you've heard in
 * the last two weeks wait behind the rest: an old story is fine with a new joke, and tiresome with the same one. Those you
 * heard only days ago (`RUSH_RESTED`; as a Twisted, `TALE_APART`) wait behind everything, the new
 * ones too, and behind those, what you've had on `day` already: right after one Rush, another isn't the same one again.
 */
export function rushClaims(deck: Deck, how: Picking & { day?: string }, longest = 82): Claim[] {
  const said = deck.trios.flatMap((t) => saidNext(t, how.met[t.id]));
  // (A Pop the Lie that fooled you puts its first card near the front. From then on it's one you've met, like any other, whatever its stop says.)
  const met = { ...how.met, ...Object.fromEntries(said.flatMap(({ id }) => (how.met[id]!.said ? [[id, { ...how.met[id]!, ok: how.met[id]!.n }]] : []))) };
  const ok = inPlayOrder([...deck.claims, ...said].filter((s) => s.say.length <= longest && inSeason(s, how.month) && !spoils(s, how.soon)), { ...how, met, today: undefined });
  const today = (s: Claim) => how.day !== undefined && (heardOn(how.met[s.id]!) >= how.day || backWithin(how.met[s.id], how.day, TALE_APART));
  const old = ok.filter((s) => met[s.id]);
  const lately = (s: Claim) => how.day !== undefined && daysBetween(heardOn(met[s.id]!), how.day) < RUSH_RESTED[met[s.id]!.ok * 2 > met[s.id]!.n ? "right" : "fooled"];
  // (Its other telling, where that has a joke of its own, is told when that joke's turn comes; with the others it's either one.)
  const back = (s: Claim): Claim => {
    if (s.said) return s;
    const [joke] = nextJoke(s, how.met[s.id]!);
    return joke === "back" ? toldAgain(retold(s, how)) : joke === "turned" ? flipped(s) : s.flip?.punch ? s : retold(s, how);
  };
  /** When you last heard the joke it would have. (A Pop the Lie has one for each of its three, and its lie's is also what its stop ends on when it comes back.) */
  const had = (s: Claim): string => {
    const m = how.met[s.id]!;
    if (!s.said) return nextJoke(s, m)[1];
    return !s.troo ? (jokesOf(m).back ?? "") : m.said && m.said.n >= s.said.of.says.length ? m.said.last : "";
  };
  const worn = (s: Claim) => how.day !== undefined && met[s.id]!.ok > 0 && had(s) !== "" && daysBetween(had(s), how.day) < LATELY;
  const due = old.filter((s) => !today(s) && !lately(s));
  const rested = due.filter((s) => !worn(s)).map(back);
  const tired = due.filter(worn).sort((a, b) => (had(a) < had(b) ? -1 : had(a) > had(b) ? 1 : 0)).map(back);
  // (With no more new ones either, what you heard longest ago.)
  const again = [...old.filter((s) => !today(s) && lately(s)).sort((a, b) => (heardOn(met[a.id]!) < heardOn(met[b.id]!) ? -1 : heardOn(met[a.id]!) > heardOn(met[b.id]!) ? 1 : 0)), ...old.filter(today)].map(back);
  const easy = ok.filter((s) => !how.met[s.id] && s.level === 1 && !how.soon?.has(s.id)).slice(0, 3);
  const fresh = [...easy, ...ok.filter((s) => !how.met[s.id] && !easy.includes(s))];
  const out: Claim[] = [];
  while (rested.length || tired.length || fresh.length || again.length) {
    const from = (out.length % RUSH_NEW === RUSH_NEW - 1 ? [fresh, rested, tired, again] : [rested, tired, fresh, again]).find((list) => list.length)!;
    out.push(from.shift()!);
  }
  // (Of two about the same thing, the second waits: the first has told it.)
  const late = out.filter((s, i) => ALIKE.some((all) => all.includes(s.id) && out.slice(0, i).some((x) => all.includes(x.id))));
  return unstreaked([...out.filter((s) => !late.includes(s)), ...late]);
}

/** Never more than three of the same answer in a row, where the list allows it. */
export function unstreaked(list: readonly Claim[], most = 3): Claim[] {
  const left = [...list];
  const out: Claim[] = [];
  while (left.length) {
    const tail = out.slice(-most);
    const same = tail.length === most && tail.every((s) => s.troo === tail[0]!.troo) ? tail[0]!.troo : null;
    const at = same === null ? 0 : left.findIndex((s) => s.troo !== same);
    out.push(left.splice(at < 0 ? 0 : at, 1)[0]!);
  }
  return out;
}
