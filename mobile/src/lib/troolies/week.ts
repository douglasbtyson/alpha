/**
 * Your week: what seven days of flights, Sun Day to Saturn Day, say about you (docs/troolies.md). A small
 * tally is kept as each flight lands. Once the week is over, Oo tells you what kind of flier you were:
 * whatever stood out the most in what you really did, with the numbers it goes by. No React Native
 * imports, so it is unit-tested.
 */
import { dayNamed, planetOf, stopsOf, weekday, type PlanetId } from "./days";
import { daysBetween, inSeason, monthOf, seedOf, type Met } from "./flight";
import { perfect, spheresLit, trickOf, type Run } from "./game";
import type { LookId } from "./looks";
import { quoted } from "./quotes";
import { commas } from "./share";
import { TRICKS, TRICK_IDS } from "./tricks";
import type { Claim, StopKind, Story, Trick } from "./types";

/** So many of one thing, out of so many. */
export type Of = [n: number, of: number];

/** What's kept of a week, from the flights that landed in it: the days' and the free ones. */
export interface Tally {
  /** The Sunday it began on. */
  of: string;
  flights: number;
  /** Free ones among them, those landed with no light left, and the perfect ones. */
  free: number;
  dark: number;
  perfect: number;
  /** Stops answered right, of how many: all of them, and each kind. */
  right: Of;
  kinds: Partial<Record<StopKind, Of>>;
  /** Troo or Lies you called troo, of how many. */
  troo: Of;
  /** Fibs found on the first tap. */
  first: number;
  /** Gold stars that paid off, of how many put down. */
  stars: Of;
  /** Oo's bluffs you saw through, of how many it told you. */
  bluffs: Of;
  /** Answers you stuck to when Oo asked if you were sure, of how many times it asked. */
  stuck: Of;
  /** The most right in a row on one flight. */
  longest: number;
  /** Stories that had fooled you every time, until now. (Wherever you met them: on a flight, a Rush or a hunt.) */
  even: number;
  /** How often each trick got you. */
  fell: Partial<Record<Trick, number>>;
}

/** What's kept about your weeks: the one that's on, the one before it until you've been told about it, the last one told, and everything you've been, the latest first. */
export interface Weeks {
  now: Tally | null;
  past: Tally | null;
  told: { of: string; right: Of } | null;
  been: readonly FlierId[];
}

export const NO_WEEKS: Weeks = { now: null, past: null, told: null, been: [] };

/** How many days of a week you have to have flown, and how many stops, for there to be something to say about it. */
export const ENOUGH = { days: 3, stops: 12 };

const shifted = (day: string, by: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + by * 864e5).toISOString().slice(0, 10);
/** The Sunday a day's week began on. */
export const weekOf = (day: string): string => shifted(day, -weekday(day));

const blank = (of: string): Tally => ({ of, flights: 0, free: 0, dark: 0, perfect: 0, right: [0, 0], kinds: {}, troo: [0, 0], first: 0, stars: [0, 0], bluffs: [0, 0], stuck: [0, 0], longest: 0, even: 0, fell: {} });

/** Something added to the week that `day` is in. The first thing in a new week puts the one before it aside, until you've been told about it. */
function during(weeks: Weeks, day: string, add: (t: Tally) => Tally): Weeks {
  const of = weekOf(day);
  const { now, told } = weeks;
  // (A flight left on last week's last day, landing late, is no part of this one. A week further ahead than that is the iPhone's clock having been wrong: it starts again from here.)
  if (now && shifted(now.of, -7) === of) return weeks;
  if (now?.of === of) return { ...weeks, now: add(now) };
  return { ...weeks, past: now && now.of !== told?.of ? now : weeks.past, now: add(blank(of)) };
}

/** A story that had fooled you every time didn't, this time. */
export const evened = (weeks: Weeks, day: string): Weeks => during(weeks, day, (t) => ({ ...t, even: t.even + 1 }));

const plus = ([n, of]: Of = [0, 0], yes: boolean): Of => [n + (yes ? 1 : 0), of + 1];

/** A flight has landed. */
export const withFlight = (weeks: Weeks, run: Run, day: string): Weeks =>
  during(weeks, day, (before) => {
    const t: Tally = {
      ...before,
      kinds: { ...before.kinds },
      fell: { ...before.fell },
      flights: before.flights + 1,
      free: before.free + (run.mode === "free" ? 1 : 0),
      dark: before.dark + (spheresLit(run) ? 0 : 1),
      perfect: before.perfect + (perfect(run) ? 1 : 0),
      longest: Math.max(before.longest, run.longest),
    };
    run.marks.forEach((m, i) => {
      const s = run.stops[i];
      if (!s) return;
      t.right = plus(t.right, m.ok);
      t.kinds[m.kind] = plus(t.kinds[m.kind], m.ok);
      if (s.kind === "claim") t.troo = plus(t.troo, s.troo === m.ok);
      if (m.kind === "fib" && m.ok && m.off === 1) t.first++;
      if (m.gold) t.stars = plus(t.stars, m.ok);
      if (m.stuck !== undefined) t.stuck = plus(t.stuck, m.stuck);
      if (run.asked.includes(i) && run.tips.some((x) => x.at === i && x.bluff)) t.bluffs = plus(t.bluffs, m.ok);
      const trick = m.ok ? null : trickOf(s);
      if (trick) t.fell[trick] = (t.fell[trick] ?? 0) + 1;
    });
    return t;
  });

/** How far more often than expected something happened: `x` times out of `n`, where a share of `p` would be ordinary. */
const above = ([x, n]: Of, p: number) => (n ? (x - n * p) / Math.sqrt(n * p * (1 - p)) : 0);
const share = ([x, n]: Of) => (n ? x / n : 0);
const did = (t: Tally, kind: StopKind): Of => t.kinds[kind] ?? [0, 0];
/** Good at one kind of stop: at least `least` of them and most of them right. How much it stands out goes by how often an ordinary flier gets them. */
const goodAt = (kind: StopKind, least: number, usual: number) => (t: Tally) => {
  const mine = did(t, kind);
  return mine[1] >= least && share(mine) >= 0.8 ? Math.max(0.1, above(mine, usual)) : 0;
};
/** Something that has to happen at least `least` times to be worth a word, and stands out more with each one after that. */
const often = (n: number, least: number, first: number, more: number) => (n >= least ? first + more * (n - least) : 0);
/** Said one of the two, troo or lie, more than anyone would by chance. */
const leaning = (said: Of) => (said[1] >= 10 && share(said) >= 0.6 ? above(said, 0.5) : 0);
const every = ([n, of]: Of) => n === of;
const outOf = ([n, of]: Of) => `${n} of ${of}`;
const times = (n: number) => (n === 2 ? "twice" : `${n} times`);
/** How many stories got past you: not the lies of your own that Oo caught. */
const past = (t: Tally) => t.right[1] - t.right[0] - (did(t, "bend")[1] - did(t, "bend")[0]);
const gotAway = ([n, of]: Of) => (n === of ? "No truths were harmed." : of - n === 1 ? "One got away. It sends its regards." : "The others send their regards.");

export interface Flier {
  /** What it's called: "THE", and then its words, each on a line. */
  name: readonly string[];
  /** What Oo has put on for it. */
  wears: LookId;
  /** What it goes by, when a whole week can go by without any of that. */
  by?: StopKind | "stars" | "bluffs" | "stuck";
  /** How much it stands out this week; 0 when it isn't so. */
  how(t: Tally): number;
  /** What Oo says about it, with the numbers it goes by. */
  says(t: Tally): string;
}

export type FlierId =
  | "comeback" | "believer" | "doubter" | "unfoolable" | "showoff" | "traveler" | "calculator" | "egghead" | "cracker" | "popper" | "fixer"
  | "bloodhound" | "heckler" | "locksmith" | "surething" | "firework" | "whisperer" | "friend" | "stoneface" | "weathervane" | "nightpilot" | "hothand" | "explorer" | "sport" | "flipper" | "copilot";

/** Every kind of flier there is. (When two stand out as much, it's the one that comes first here.) */
export const FLIERS: Readonly<Record<FlierId, Flier>> = {
  comeback: { name: ["THE", "COMEBACK", "KID"], wears: "patch", how: (t) => often(t.even, 3, 0.75, 0.04), says: (t) => `${t.even} stories used to fool you. Used to.` },
  believer: { name: ["THE", "BELIEVER"], wears: "lashes", how: (t) => leaning(t.troo), says: ({ troo: [n, of] }) => `You said troo ${n} times out of ${of}. Lies love you.` },
  doubter: { name: ["THE", "DOUBTER"], wears: "monocle", how: ({ troo: [n, of] }) => leaning([of - n, of]), says: ({ troo: [n, of] }) => `You said lie ${of - n} times out of ${of}. Even the truth got nervous.` },
  unfoolable: { name: ["THE", "UNFOOLABLE"], wears: "crown", how: (t) => (share(t.right) >= 0.88 ? 0.9 + (share(t.right) - 0.88) * 10 : 0), says: () => "The lies would like to speak to your manager." },
  showoff: { name: ["THE", "SHOW-OFF"], wears: "crown", how: (t) => often(t.perfect, 2, 0.95, 0.35), says: (t) => `${t.perfect} perfect flights in one week. Save some for the rest of us.` },
  traveler: { name: ["THE", "TIME", "TRAVELER"], wears: "monocle", by: "warp", how: goodAt("warp", 3, 0.66), says: (t) => `${outOf(did(t, "warp"))} Time Warps right. So who wins the next World Series?` },
  calculator: { name: ["THE", "HUMAN", "CALCULATOR"], wears: "beanie", by: "guess", how: goodAt("guess", 3, 0.66), says: (t) => `${outOf(did(t, "guess"))} Ballparks right. Would you do my taxes?` },
  egghead: { name: ["THE", "EGGHEAD"], wears: "tall", by: "eggs", how: goodAt("eggs", 4, 0.56), says: (t) => `${outOf(did(t, "eggs"))} eggs called. The chickens are talking about you.` },
  cracker: { name: ["THE", "PLANET", "CRACKER"], wears: "helmet", by: "boss", how: goodAt("boss", 4, 0.78), says: (t) => `${outOf(did(t, "boss"))} Big Ones cracked. The other planets are hiding.` },
  popper: { name: ["THE", "BUBBLE", "POPPER"], wears: "nose", by: "trio", how: goodAt("trio", 3, 0.66), says: (t) => `${outOf(did(t, "trio"))} lies popped. ${gotAway(did(t, "trio"))}` },
  fixer: { name: ["THE", "FIXER"], wears: "bait", by: "fib", how: (t) => (t.first >= 2 ? goodAt("fib", 3, 0.72)(t) : 0), says: (t) => `${outOf(did(t, "fib"))} fibs fixed, ${t.first} on the first tap. Now, about my sink.` },
  bloodhound: { name: ["THE", "BLOODHOUND"], wears: "nose", by: "fishy", how: goodAt("fishy", 2, 0.78), says: (t) => `${outOf(did(t, "fishy"))} fishy posts sniffed out. Who’s a good flier?` },
  heckler: { name: ["THE", "HECKLER"], wears: "third", by: "tale", how: goodAt("tale", 2, 0.68), says: (t) => `${outOf(did(t, "tale"))} tall tales seen through. Tough crowd.` },
  locksmith: { name: ["THE", "LOCKSMITH"], wears: "monocle", by: "twisted", how: goodAt("twisted", 2, 0.72), says: (t) => `${outOf(did(t, "twisted"))} twisted stories unlocked. I’ve moved my diary.` },
  surething: { name: ["THE", "SURE", "THING"], wears: "flames", by: "stars", how: ({ stars }) => (stars[0] >= 4 && share(stars) >= 0.8 ? 0.35 + above(stars, 0.78) : 0), says: ({ stars }) => `${every(stars) ? `${stars[0]} gold stars, and not one burned` : `${outOf(stars)} gold stars paid off`}. You know what you know.` },
  firework: { name: ["THE", "FIREWORK"], wears: "party", by: "stars", how: ({ stars: [n, of] }) => (of - n >= n ? often(of - n, 2, 0.9, 0.4) : 0), says: ({ stars: [n, of] }) => `You burned ${of - n} gold stars. They were very pretty.` },
  whisperer: { name: ["THE", "Oo", "WHISPERER"], wears: "third", by: "bluffs", how: ({ bluffs }) => (every(bluffs) ? often(bluffs[0], 2, 1, 0.35) : 0), says: ({ bluffs }) => `I bluffed ${times(bluffs[0])}. You didn’t even blink.` },
  friend: { name: ["Oo’S", "BEST", "FRIEND"], wears: "stache", by: "bluffs", how: ({ bluffs: [n, of] }) => (of - n > n ? often(of - n, 2, 1.05, 0.35) : 0), says: ({ bluffs: [n, of] }) => `I bluffed, and you believed me ${times(of - n)}. I feel awful. Mostly.` },
  stoneface: { name: ["THE", "STONE", "FACE"], wears: "specs", by: "stuck", how: ({ stuck }) => (every(stuck) ? often(stuck[0], 3, 0.9, 0.3) : 0), says: ({ stuck }) => `I asked if you were sure ${times(stuck[0])}. You never blinked.` },
  weathervane: { name: ["THE", "WEATHER", "VANE"], wears: "beanie", by: "stuck", how: ({ stuck: [n, of] }) => often(of - n, 2, 0.95, 0.35), says: ({ stuck: [n, of] }) => `I asked “You sure?” and you switched ${times(of - n)}. I can’t believe that works.` },
  nightpilot: { name: ["THE", "NIGHT", "PILOT"], wears: "specs", how: (t) => often(t.dark, 2, 0.8, 0.35), says: (t) => `You landed in the dark ${times(t.dark)}. I didn’t see a thing.` },
  hothand: { name: ["THE", "HOT", "HAND"], wears: "flames", how: (t) => often(t.longest, 8, 0.7, 0.15), says: (t) => `${t.longest} right in a row. Please don’t touch the furniture.` },
  explorer: { name: ["THE", "EXPLORER"], wears: "moon", how: (t) => often(t.free, 3, 0.75, 0.1), says: (t) => `${t.free} extra flights. Do you live up here now?` },
  sport: { name: ["THE", "GOOD", "SPORT"], wears: "paper", how: (t) => (share(t.right) <= 0.55 ? 0.6 + (0.55 - share(t.right)) * 8 : 0), says: (t) => `${past(t)} got past you, and you kept flying. I like you best.` },
  flipper: { name: ["THE", "COIN", "FLIPPER"], wears: "rings", how: ({ troo: [n, of] }) => (of >= 12 && Math.abs(of - 2 * n) <= 1 ? 0.6 : 0), says: ({ troo: [n, of] }) => `You said troo ${n} times and lie ${of - n} times. Was that a coin?` },
  copilot: { name: ["THE", "CO-PILOT"], wears: "cap", how: () => 0.3, says: (t) => `${t.flights} flights, ${t.right[1]} stories. I saved you the window seat.` },
};

export const FLIER_IDS = Object.keys(FLIERS) as FlierId[];

/** How much more something has to stand out for you to be told it again: next week, the week after that, and so on. */
const AGAIN = [2, 1.2, 0.8, 0.5, 0.3];

/** What stood out the most: something you haven't been lately, unless there's nothing else to say. */
export function flierFor(t: Tally, been: readonly FlierId[]): FlierId {
  let best: FlierId = "copilot";
  let most = -Infinity;
  for (const id of FLIER_IDS) {
    const how = FLIERS[id].how(t);
    const counts = how - (AGAIN[been.indexOf(id)] ?? 0);
    if (how > 0 && counts > most) [best, most] = [id, counts];
  }
  return best;
}

/** Kinds that are each other's opposite: which of the two you were takes knowing yourself. */
const OPPOSITES: readonly (readonly [FlierId, FlierId])[] = [
  ["believer", "doubter"],
  ["surething", "firework"],
  ["whisperer", "friend"],
  ["stoneface", "weathervane"],
  ["unfoolable", "sport"],
  ["showoff", "nightpilot"],
];

/** Whether what a kind of flier goes by came up at all in a week: nobody who never saw a lock takes themselves for the Locksmith. */
const cameUp = (t: Tally, { by }: Flier): boolean => !by || (by === "stars" || by === "bluffs" || by === "stuck" ? t[by] : did(t, by))[1] > 0;

/**
 * What you're shown before you're told: three kinds of flier, one of them what you were, the other two
 * lies about you, by the same numbers. Its opposite is one of those, when it has one, and no two of the
 * three are dressed alike. Nothing, when there aren't two such lies to be had.
 */
export function lineUp({ tally: t, id }: Pick<Told, "tally" | "id">): FlierId[] {
  const at = (what: string) => seedOf(`${t.of} ${what}`);
  const lies = FLIER_IDS.filter((x) => x !== id && FLIERS[x].how(t) === 0 && cameUp(t, FLIERS[x])).sort((a, b) => at(a) - at(b));
  const opposite = OPPOSITES.find((two) => two.includes(id))?.find((x) => x !== id);
  const three = [id];
  for (const x of [...lies.filter((x) => x === opposite), ...lies]) if (three.length < 3 && three.every((y) => FLIERS[y].wears !== FLIERS[x].wears)) three.push(x);
  return three.length < 3 ? [] : three.sort((a, b) => at(`which ${a}`) - at(`which ${b}`));
}

/** What's said once you've picked one of the three, by whether that was you: they take turns, week by week. */
export const GUESSED = {
  knew: ["YOU KNOW YOURSELF", "NO FOOLING YOU", "YOU’D KNOW YOU ANYWHERE"],
  no: ["THAT WAS SOMEBODY ELSE", "SURPRISE. IT’S YOU.", "THAT WAS A LIE ABOUT YOU"],
} as const;
export const guessed = (knew: boolean, week: string): string => {
  const all = GUESSED[knew ? "knew" : "no"];
  return all[(((daysBetween("2026-12-20", week) / 7) % all.length) + all.length) % all.length]!;
};

/** In a sentence: "the Time Traveler", "Oo’s Best Friend". */
export const calledAs = (id: FlierId): string =>
  FLIERS[id].name
    .join(" ")
    .toLowerCase()
    .replace(/(^|[ -])[a-z]/g, (c) => c.toUpperCase())
    .replace(/^The /, "the ");

/** A finished week, as it's told. */
export interface Told {
  tally: Tally;
  id: FlierId;
  /** Its seven days, Sun Day first: each one's planet, and what you scored there, if you flew it. */
  days: { day: string; planet: PlanetId; score: number | null }[];
  /** The best score among them. */
  best: number;
  /** The trick that got you the most, if one did more than once. */
  trick: { id: Trick; times: number } | null;
  /** What you were the week before, and whether you've got more of them right since. */
  was: { id: FlierId; better: boolean } | null;
  /** Every kind of flier you've been by now, each once, by when you last were one: this one comes last. */
  all: readonly FlierId[];
}

/** The kind of lie that got you the most, and how far you've got with getting even: how many of its kind you've caught since you were told. */
export const evenText = (trick: NonNullable<Told["trick"]>, back: number): string => evenParts(trick, back).join(" ");

/** The same, in the parts it may break between: "7 times." never ends up on a line of its own. */
export function evenParts({ id, times }: NonNullable<Told["trick"]>, back: number): string[] {
  const { many } = TRICKS[id];
  if (back >= times) return [`You and ${many} are even.`];
  if (back) return [`${back} back.`, `${times - back} to go!`];
  return [`${many[0]!.toUpperCase()}${many.slice(1)}`, `got you ${times === 2 ? "twice" : `${times} times`}.`];
}

/** The week you haven't been told about yet, if there is one: last week, or this one once Saturday's flight has landed. Not one with next to nothing in it. */
export function weekToTell({ weeks, days }: { weeks: Weeks; days: Record<string, { score: number }> }, today: string): Told | null {
  const thisWeek = weekOf(today);
  const over = weekday(today) === 6 && days[today] ? thisWeek : shifted(thisWeek, -7);
  const { told, been } = weeks;
  const t = [weeks.now, weeks.past].find((x) => x?.of === over);
  if (!t || t.of === told?.of || t.right[1] < ENOUGH.stops) return null;
  const seven = Array.from({ length: 7 }, (_, i) => shifted(t.of, i)).map((day) => ({ day, planet: planetOf(day).id, score: days[day]?.score ?? null }));
  const scores = seven.flatMap(({ score }) => (score === null ? [] : [score]));
  if (scores.length < ENOUGH.days) return null;
  const [trick, n] = (Object.entries(t.fell) as [Trick, number][]).reduce<[Trick | null, number]>((a, b) => (b[1] > a[1] ? b : a), [null, 1]);
  const id = flierFor(t, been);
  return {
    tally: t,
    id,
    days: seven,
    best: Math.max(...scores),
    trick: trick && { id: trick, times: n },
    was: told?.of === shifted(t.of, -7) && been[0] ? { id: been[0], better: share(t.right) > share(told.right) } : null,
    all: [...new Set([id, ...been])].reverse(),
  };
}

/** You've been told. */
export const heard = (weeks: Weeks, { tally, id }: Pick<Told, "tally" | "id">): Weeks => ({ ...weeks, past: weeks.past?.of === tally.of ? null : weeks.past, told: { of: tally.of, right: tally.right }, been: [id, ...weeks.been].slice(0, 60) });

/** The one to tell at dinner: of the Troo or Lies you met that week, the one people like best, and new to you if there is one. */
export function dinnerStory(stories: readonly Story[], met: Record<string, Met | undefined>, week: string): Claim | null {
  const month = monthOf(shifted(week, 6));
  const worth = (s: Claim) => (s.fun ?? 3) + (met[s.id]!.n > 1 ? 0 : 0.5);
  return (
    stories
      .filter((s): s is Claim => {
        const m = met[s.id];
        const at = m ? daysBetween(week, m.last) : -1;
        // (Not one whose season is over.)
        return s.kind === "claim" && at >= 0 && at < 7 && inSeason(s, month);
      })
      .sort((a, b) => worth(b) - worth(a) || seedOf(week + a.id) - seedOf(week + b.id))[0] ?? null
  );
}

/** What's sent to a friend: what you were, why, and a question. */
export const weekText = ({ tally, id }: Pick<Told, "tally" | "id">): string => `This week in Troolies I was ${calledAs(id)}.\n${quoted(FLIERS[id].says(tally))}\n${outOf(tally.right)} right. What would you be?`;

type Flown = Record<string, { score: number; grid?: string }>;
/** Whether nothing got past you on a day's flight, going by its marks (`gridOf`): not a stop, nor a question of a Big One. */
const flawless = (grid: string | undefined, day: string): boolean => Boolean(grid) && !grid!.includes("⚫") && grid!.split("🌟").length - 1 === stopsOf(planetOf(day).id, "boss");
const bestDay = (days: Flown, day: string) => Object.entries(days).reduce<{ score: number; grid?: string }>((best, [d, flown]) => (d < day && weekday(d) === weekday(day) && flown.score > best.score ? flown : best), { score: 0 });

/** Your best flight on a day's own planet, before that day; 0 when there's none. */
export const bestOn = (days: Flown, day: string): number => bestDay(days, day).score;

/** What there is to beat today, once you've flown to the day's planet before. There's next to nothing left to beat when it was perfect (`gridOf`): then the thing is to do it again. */
export function toBeat(days: Flown, day: string): string | null {
  const { score, grid } = bestDay(days, day);
  return score ? `${dayNamed(planetOf(day))} best: ${commas(score)}. ${flawless(grid, day) ? "Again?" : "Beat it."}` : null;
}

/** How many of the days' flights before `day`, one after another, were perfect. (A day you didn't fly breaks nothing.) */
export function perfectRun(days: Flown, day: string): number {
  const flown = Object.keys(days).filter((d) => d < day).sort().reverse();
  const end = flown.findIndex((d) => !flawless(days[d]!.grid, d));
  return end < 0 ? flown.length : end;
}

/** From how many perfect flights in a row on they're counted out loud. */
export const IN_A_ROW = 3;

/** What's at stake today for somebody who never misses. Nothing is said once it's over. */
export function atStake(days: Flown, day: string): string | null {
  const n = perfectRun(days, day);
  return n >= IN_A_ROW ? `${n} perfect in a row. No pressure.` : null;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const some = (v: unknown): Of => (Array.isArray(v) ? [Math.min(num(v[0]), num(v[1])), num(v[1])] : [0, 0]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: readonly StopKind[] = ["claim", "trio", "fib", "bend", "warp", "guess", "eggs", "fishy", "tale", "twisted", "boss"];

function tallyFrom(v: unknown): Tally | null {
  const t = v as Partial<Tally> | null | undefined;
  if (!t || typeof t !== "object" || !DAY.test(String(t.of))) return null;
  const kinds: Tally["kinds"] = {};
  for (const k of KINDS) if (t.kinds?.[k]) kinds[k] = some(t.kinds[k]);
  const fell: Tally["fell"] = {};
  for (const k of TRICK_IDS) if (num(t.fell?.[k])) fell[k] = num(t.fell?.[k]);
  return { of: weekOf(t.of!), flights: num(t.flights), free: num(t.free), dark: num(t.dark), perfect: num(t.perfect), right: some(t.right), kinds, troo: some(t.troo), first: num(t.first), stars: some(t.stars), bluffs: some(t.bluffs), stuck: some(t.stuck), longest: num(t.longest), even: num(t.even), fell };
}

/** What was kept about your weeks, read back carefully. */
export function weeksFrom(v: unknown): Weeks {
  const w = v as Partial<Weeks> | null | undefined;
  if (!w || typeof w !== "object") return NO_WEEKS;
  return {
    now: tallyFrom(w.now),
    past: tallyFrom(w.past),
    told: w.told && DAY.test(String(w.told.of)) ? { of: w.told.of, right: some(w.told.right) } : null,
    been: Array.isArray(w.been) ? w.been.filter((id) => FLIER_IDS.includes(id)) : [],
  };
}
