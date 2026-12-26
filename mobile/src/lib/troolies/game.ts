/**
 * Troolies' rules: points, the streak, the three spheres, and how far a flight has got
 * (docs/troolies.md). No React Native imports, so it is unit-tested.
 */
import type { PlanetId } from "./days";
import { tellingOf } from "./deck";
import { nearly } from "./twisted";
import type { Claim, Deck, StopKind, Story, Topic, Trick } from "./types";

export const SPHERES = 3;

export const SCORE = {
  /** Troo or Lie. */
  claim: 100,
  /** Pop the Lie. */
  trio: 200,
  /** Fix the Fib: half of it on the second tap. */
  fib: 200,
  /** Smells Fishy: this much less for each wrong tap. */
  fishy: 200,
  fishyOff: 50,
  /** Tall Tale: each lie, the moment it's caught; and at its end, when nothing got by, as much again, or all of it when there was no lie to catch: this much less for a true line called a lie. */
  taleLie: 100,
  tale: 200,
  taleOff: 50,
  /** Twisted, on the first try: this much less for each one after it. */
  twisted: 300,
  twistedOff: 100,
  /** Chicken or Egg: one of two, like a Troo or Lie. */
  eggs: 100,
  /** Time Warp: the most for being close, and for the exact year; half on the second shot. This share of the dial off, a year is worth nothing. */
  warp: 300,
  warpExact: 500,
  warpFar: 0.4,
  /** Ballpark: the most for being close, and on the nose; half on the second shot. */
  park: 300,
  parkNose: 500,
  /**
   * The Big One: each question; and what the truth bomb adds as it goes off: with a miss behind you,
   * thrown without the last question, and after all three right. Once it's armed the last question is all
   * for the bomb, and pays nothing of its own (`bossPays`): double or nothing. Torn between two answers,
   * the sure thing is the better bet, since a miss puts out a light, too; two in three sure, going on is.
   */
  boss: 150,
  bomb: 300,
  bombNow: 600,
  bombAll: 1200,
  /** The Big One's questions. The first two both right, and the bomb can be thrown without the last. */
  bossAsks: 3,
  /** A gold star, by how many Troo or Lies you've held it past: right, it adds this, whatever the streak; wrong, it burns. (It grows only a little: when it more than tripled, holding it to the last one was always right, and there was nothing to decide.) */
  star: [1000, 1100, 1200],
  /** What's left of an answer's points when Oo told you it. (A bluff you saw through costs nothing.) */
  asked: 0.5,
  /** Each sphere still lit at the end. */
  sphere: 500,
  /** This many right in a row lights a sphere again; on the Moon, one is enough. */
  relight: 3,
} as const;

/** What a streak multiplies points by: ×1, then ×2 from two in a row, up to ×5. */
export function multiplier(streak: number): number {
  return Math.min(5, 1 + Math.floor(Math.max(0, streak) / 2));
}

/**
 * How many right answers in a row light a sphere again, with `lit` of them still on. On the Moon, where a
 * flight starts with every light out, it takes one for the first, two for the next and three for the
 * last: the first right answer is a relief, and the dark lasts most of the way, however good you are.
 */
export const relightAfter = (planet: PlanetId | null, lit: number): number => (planet === "moon" ? Math.min(lit + 1, SCORE.relight) : SCORE.relight);

/** How many gold stars a flight has: one, and on Saturn two. (Your very first has none: it's started without.) */
export const starsOn = (planet: PlanetId | null): number => (planet === "saturn" ? 2 : 1);

/** Points for a Time Warp guess `off` years from the answer on a dial `span` years wide: half of it on the second shot. */
export function warpPoints(off: number, span: number, shot: 1 | 2 = 1): number {
  const d = Math.abs(off);
  const full = d === 0 ? SCORE.warpExact : SCORE.warp * Math.max(0, 1 - d / (span * SCORE.warpFar));
  return Math.round(full / shot / 10) * 10;
}

/**
 * How many years off still counts as a hit, on a dial `span` years wide: 6 in 100, and never less than 2.
 * (It was 10 when there was only one shot. With two that let somebody with no idea at all, who only ever
 * goes for the middle, get two in three; like this it's fewer than half.)
 */
export function warpReach(span: number): number {
  return Math.max(2, Math.round(span * 0.06));
}

/** Near enough to keep the streak and the spheres. */
export function warpClose(off: number, span: number): boolean {
  return Math.abs(off) <= warpReach(span);
}

/** A miss by next to nothing: about a third further out than what still counts. */
export function warpAlmost(off: number, span: number): boolean {
  return !warpClose(off, span) && Math.abs(off) <= warpReach(span) + Math.ceil(warpReach(span) / 3);
}

/** What finding a fib pays, or slipping one of your own past Oo: half on the second try. */
export const fibPoints = (tap: 1 | 2): number => SCORE.fib / tap;

/** What a post's three fishy bits pay, with so many wrong taps on the way. */
export const fishyPoints = (wrong: number): number => SCORE.fishy - SCORE.fishyOff * wrong;
/** What a Tall Tale pays at its end, with nothing got by: `lies` it had in it, each of which has paid already, and so many of its true lines called one on the way. */
export const talePoints = (lies: number, wolf: number): number => (lies ? SCORE.tale - SCORE.taleLie : SCORE.tale) - SCORE.taleOff * wolf;

/** What a Twisted pays, opened on that try. */
export const twistedPoints = (nth: number): number => SCORE.twisted - SCORE.twistedOff * (nth - 1);

/** One answer on a flight. */
export interface Mark {
  id: string;
  kind: StopKind;
  ok: boolean;
  /** Points it earned, multiplier included. */
  points: number;
  /** For The Big One, how many of its three questions were right. */
  hits?: number;
  /** For Time Warp, how many years off. For Ballpark, 0 on the nose, or else which shot it was (1 or 2). For Fix the Fib, which tap it was. For Smells Fishy, how many wrong ones there were. For Tall Tale, how many of its lines you took for what they weren't. For Twisted, which try it was. */
  off?: number;
  /** A gold star was on it. */
  gold?: boolean;
  /** The Big One's truth bomb was thrown before the last question, which was never answered. */
  early?: true;
  /** Oo asked if you were sure: whether you stuck to your answer, or switched. */
  stuck?: boolean;
}

export type Mode = "daily" | "free";

/** What Oo whispers about a Troo or Lie when it's asked: which stop it's at, and whether it's a bluff. */
export interface Tip {
  at: number;
  bluff: boolean;
}

/** The Big One under way: how many of its questions were answered, how many right, and what they earned. */
export interface Part {
  asked: number;
  hits: number;
  points: number;
}

/** A flight under way. */
export interface Run {
  mode: Mode;
  /** The day it's for (daily) or was flown on. */
  day: string;
  stops: Story[];
  /** The stop it's at; `stops.length` once it's landed. */
  at: number;
  /** Which of the three spheres are lit, left to right. */
  lit: [boolean, boolean, boolean];
  /** Right answers in a row now, the most so far, and how many since a sphere was last lit again. */
  streak: number;
  longest: number;
  charge: number;
  score: number;
  marks: Mark[];
  /** The Big One, while it's under way. */
  part: Part | null;
  /** What the stop you're at has paid already, before it's over: the lies caught so far in a Tall Tale. */
  earned: number;
  /** What was locked in at the stop you're at, on a dial that's still running on to its answer: a Time Warp's year, a Ballpark's one or two numbers. On a Fix the Fib, the first tap, counting its pieces from 1, once it has missed; on a Your Turn to Lie, each lie as it's told, and one that Oo caught once more when it has had its say. On a Troo or Lie, the answer that Oo stopped to ask if you're sure (`SAID`); on a Smells Fishy, each tap that counted, as its place in `bitsOf` counted from 1; on a Twisted, each try (`keptAs`). (Leaving and coming back isn't another shot.) */
  locked: number[];
  /** The Troo or Lie where Oo means to stop your answer at the portal and ask if you're sure, or `SURE.star`; null on a flight where it won't ask. */
  sure: number | null;
  /** The gold stars still in hand, and the stops the others were put on. */
  stars: number;
  starred: number[];
  /** The planet it's on, with what's different there (days.ts); null on the very first flight, which has nothing extra. */
  planet: PlanetId | null;
  /** What Oo would whisper, how many times more it can be asked, and the stops where it was. */
  tips: Tip[];
  asks: number;
  asked: number[];
  /** The corner of the sky it's off to. (Only said as it sets off, so it isn't kept.) */
  topic?: Topic;
  /** It's out to get even: every story on it fooled you once. */
  payback?: boolean;
}

export function startRun(mode: Mode, day: string, stops: Story[], planet: PlanetId | null = null, tips: Tip[] = [], stars = starsOn(planet), sure: number | null = null): Run {
  // (The Moon's flight starts in the dark, and lights up as you go.)
  const on = planet !== "moon";
  return { mode, day, stops, at: 0, lit: [on, on, on], streak: 0, longest: 0, charge: 0, score: 0, marks: [], part: null, earned: 0, locked: [], sure, stars, starred: [], planet, tips, asks: Math.min(tips.length, planet === "sun" ? tips.length : 1), asked: [] };
}

/** The dark: every sphere is out. */
export const isDark = (run: Pick<Run, "lit">): boolean => !run.lit.some(Boolean);

/** How far the next light to come back has come, 0 to 1, and which it is (0-2): each right answer in a row brings it on. */
export function coming(run: Pick<Run, "lit" | "charge" | "planet">): { which: number; share: number } | null {
  const which = nextLit(run.lit);
  return which === null ? null : { which, share: Math.min(1, run.charge / relightAfter(run.planet, spheresLit(run))) };
}

/** How dark the sky is, 0 to 1: all the way with every sphere out, and on the Moon a little lighter with each right answer, as its lights come on. */
export const darkness = (run: Pick<Run, "lit" | "charge" | "planet">): number => {
  const out = 1 - spheresLit(run) / run.lit.length;
  return run.planet === "moon" ? out - (coming(run)?.share ?? 0) / run.lit.length : out === 1 ? 1 : 0;
};

/**
 * What Oo would whisper at each Troo or Lie of a flight, if you ask: mostly the truth, and a bluff one
 * time in three; on Mars it can't lie, and on Venus it does nothing else. On the Sun, where you can ask
 * every time, one of every two is a bluff, so watching its eyes pays off. `rand` decides: from the date, so everyone's day has the
 * same ones. `first`: on your very first flight Oo only offers from the third on, and it's bluffing,
 * which is how you get to know it.
 */
export function tipsFor(stops: readonly Story[], planet: PlanetId | null, rand: () => number, first = false): Tip[] {
  const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
  if (first) return claims.slice(2).map((at) => ({ at, bluff: true }));
  const sure = planet === "venus" ? true : planet === "mars" ? false : null;
  let bluff = false;
  return claims.map((at, i) => {
    bluff = sure ?? (planet === "sun" ? (i % 2 ? !bluff : rand() < 0.5) : rand() < 1 / 3);
    return { at, bluff };
  });
}

/** From how many flights landed on Oo asks "You sure?", and on what share of them: rarely enough that it still works. `star`: not at a stop picked beforehand, but wherever your star goes. */
export const SURE = { from: 6, often: 0.35, star: -1 };
/** How an answer that was stopped is kept (`Run.locked`). */
export const SAID = { lie: 1, troo: 2 } as const;

/**
 * Where Oo means to stop your answer at the portal and ask if you're sure: at a Troo or Lie that isn't the
 * first, or wherever your gold star goes. Whether you're right has nothing to do with it, so being asked
 * says nothing at all: all it can do is make you doubt what you know, which is how the best lies work, too.
 * Never on Venus, where Oo only lies and has enough to do. `rand` decides: from the date, so everyone's
 * day has it at the same one.
 */
export function sureAt(stops: readonly Story[], planet: PlanetId | null, rand: () => number, flights: number): number | null {
  const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : [])).slice(1);
  // (The star about one time in three, however many Troo or Lies there are.)
  const at = claims[Math.floor((rand() * 1.5 - 0.5) * claims.length)] ?? SURE.star;
  return rand() < SURE.often && flights >= SURE.from && planet !== "venus" ? at : null;
}

const isAsked = (run: Pick<Run, "asked" | "at">): boolean => run.asked.includes(run.at);

/** Whether Oo will stop your answer here: once a flight, where it meant to, and not where it has just told you what it is. */
export const willAsk = (run: Run): boolean => (run.sure === SURE.star ? isStarred(run) : run.sure === run.at) && !run.locked.length && !isAsked(run) && run.marks.every((m) => m.stuck === undefined);

/** What Oo whispered on the stop you're at, if you asked. */
export const tipOn = (run: Pick<Run, "tips" | "asked" | "at">): Tip | null => (isAsked(run) ? (run.tips.find((t) => t.at === run.at) ?? null) : null);

/** Whether Oo can be asked about the stop you're at: not once your star is on it, which is for what you know yourself. */
export const canAsk = (run: Run): boolean => run.asks > 0 && !isAsked(run) && !isStarred(run) && run.marks.length <= run.at && run.tips.some((t) => t.at === run.at);

/** Oo, asked about the stop you're at. */
export const ask = (run: Run): Run => (canAsk(run) ? { ...run, asks: run.asks - 1, asked: [...run.asked, run.at] } : run);

type Held = Pick<Run, "stops" | "at">;
const heldPast = (run: Held) => run.stops.slice(0, run.at).filter((s) => s.kind === "claim").length;
const starAfter = (past: number) => SCORE.star[Math.max(0, Math.min(past, SCORE.star.length - 1))]!;

/** What a gold star adds where you're at: more for every Troo or Lie it was held past. */
export const starWorth = (run: Held): number => starAfter(heldPast(run));

/** What it added at the Troo or Lie before (at the first, the same): it can be seen to grow. */
export const starWas = (run: Held): number => starAfter(heldPast(run) - 1);

/** Whether the truth bomb is armed: The Big One's first two are both right. It can be thrown now, or kept for one more. */
export const armed = (run: Pick<Run, "part">): boolean => run.part !== null && allRight(run.part, SCORE.bossAsks - 1);
const allRight = ({ asked, hits }: Pick<Part, "asked" | "hits">, of: number) => asked === of && hits === of;

/** What a right answer to The Big One's next question pays, before the streak's multiplier. The last one pays nothing of its own once the bomb is armed: what's said to be at stake is all that is, however hot the streak. */
export const bossPays = (part: Pick<Part, "asked" | "hits">): number => (allRight(part, SCORE.bossAsks - 1) ? 0 : SCORE.boss);

/** Whether the next points are the truth bomb's, armed or already in your hands: no streak multiplies those. */
export const onTheBomb = (run: Pick<Run, "part">): boolean => armed(run) || (run.part !== null && allRight(run.part, SCORE.bossAsks));

/** What the truth bomb adds as it goes off, with `asked` of The Big One's questions answered and `hits` of them right. */
export const bombPays = ({ asked, hits }: Pick<Part, "asked" | "hits">): number => (asked < SCORE.bossAsks ? SCORE.bombNow : hits === SCORE.bossAsks ? SCORE.bombAll : SCORE.bomb);

/** Whether a gold star is on the stop you're at. */
export const isStarred = (run: Pick<Run, "starred" | "at">): boolean => run.starred.includes(run.at);

/** Whether a star can go on the stop you're at: they're for the Troo or Lies you're surest of, one on each at most, put there before you answer, and never on one you had to ask Oo about. */
export const canStar = (run: Run) => run.stars > 0 && !isStarred(run) && !isAsked(run) && run.stops[run.at]?.kind === "claim";

/** What's said where there are too few later stops for the stars in hand: it's now or never. Null before that. */
export function lastStar(run: Run): string | null {
  const later = run.stops.filter((s, i) => i > run.at && s.kind === "claim").length;
  if (later >= run.stars) return null;
  return run.stars < 2 ? "Last chance to use your star" : later ? "Two stars, and two chances left" : "Last chance to use a star";
}

/** What's said once the last answer a star could go on is behind you, with a star still in hand; null otherwise. */
export function homeUnused(run: Pick<Run, "stops" | "at" | "stars">): string | null {
  if (!run.stars || run.stops[run.at]?.kind !== "claim" || run.stops.some((s, i) => i > run.at && s.kind === "claim")) return null;
  return run.stars > 1 ? "Your stars went home unused. They’ll get over it." : "Your star went home unused. It’ll get over it.";
}

/** A star put on the stop you're at, or taken back while that one isn't answered. */
export function withStar(run: Run, on: boolean): Run {
  if (on) return canStar(run) ? { ...run, stars: run.stars - 1, starred: [...run.starred, run.at] } : run;
  return isStarred(run) && run.marks.length <= run.at ? { ...run, stars: run.stars + 1, starred: run.starred.filter((at) => at !== run.at) } : run;
}

/** What an answer did, for the screen to show. */
export interface Outcome {
  run: Run;
  /** All it earned: the multiplier and the star's points included. */
  points: number;
  times: number;
  /** A gold star was on it. */
  gold: boolean;
  /** Right, against what Oo whispered when it was asked: its bluff called. */
  called: boolean;
  /** The sphere it put out or lit again (0-2), if it did; and the one that only flickered, after a miss by next to nothing. */
  lost: number | null;
  relit: number | null;
  held: number | null;
}

/** The sphere that goes out next: the rightmost still lit. */
function nextOut(lit: Run["lit"]): number | null {
  for (let i = SPHERES - 1; i >= 0; i--) if (lit[i]) return i;
  return null;
}
/** The one lit again next: the leftmost that's out. */
function nextLit(lit: Run["lit"]): number | null {
  const i = lit.indexOf(false);
  return i < 0 ? null : i;
}

const litAgain = (lit: Run["lit"], which: number) => lit.map((v, i) => v || i === which) as Run["lit"];

/** The Big One with one more of its questions answered; the other stops have only one. */
function partAfter(run: Run, ok: boolean, points: number): Part | null {
  if (run.stops[run.at]?.kind !== "boss") return null;
  const p = run.part ?? { asked: 0, hits: 0, points: 0 };
  return { asked: p.asked + 1, hits: p.hits + (ok ? 1 : 0), points: p.points + points };
}

/** One right or wrong answer's effect on the streak, the spheres and the score. `worth`: its points before the multiplier, half of them if Oo told you. A wrong one earns nothing. `near`: wrong by next to nothing (`almost`), which ends the streak but puts nothing out. */
export function answer(run: Run, ok: boolean, worth: number, near = false): Outcome {
  const gold = isStarred(run);
  if (!ok) {
    const next = nextOut(run.lit);
    const lost = near ? null : next;
    const lit = run.lit.map((v, i) => v && i !== lost) as Run["lit"];
    return { run: { ...run, lit, streak: 0, charge: 0, part: partAfter(run, false, 0) }, points: 0, times: 1, gold, called: false, lost, relit: null, held: near ? next : null };
  }
  const times = multiplier(run.streak + 1);
  const tip = tipOn(run);
  // (On Venus it only ever bluffs, and says so: seeing through that is no feat, and as good as being told.)
  const called = !!tip?.bluff && run.planet !== "venus";
  const points = Math.round(worth * (tip && !called ? SCORE.asked : 1) * times) + (gold ? starWorth(run) : 0);
  const streak = run.streak + 1;
  let charge = run.charge + 1;
  let relit: number | null = null;
  let lit = run.lit;
  if (charge >= relightAfter(run.planet, spheresLit(run))) {
    relit = nextLit(lit);
    if (relit !== null) {
      lit = litAgain(lit, relit);
      charge = 0;
    }
  }
  return { run: { ...run, lit, streak, charge, longest: Math.max(run.longest, streak), score: run.score + points, part: partAfter(run, true, points) }, points, times, gold, called, lost: null, relit, held: null };
}

/** Part of what a stop pays, before it's over: a lie caught in a Tall Tale. It's yours whatever comes of the rest of it, which is what the streak and the spheres wait for. */
export function earn(run: Run, worth: number): { run: Run; points: number; times: number } {
  const times = multiplier(run.streak + 1);
  const points = worth * times;
  return { run: { ...run, score: run.score + points, earned: run.earned + points }, points, times };
}

/** Whether a wrong answer at the stop you're at missed by next to nothing, so its light only flickers: a Time Warp's year just out of reach; one of a Tall Tale's two lies that got by, with the other one caught and no true line doubted; or a Twisted's lock that had all of it right but one. */
export function almost(run: Run, off: number | undefined): boolean {
  const s = run.stops[run.at];
  if (off === undefined) return false;
  if (s?.kind === "warp") return warpAlmost(off, s.to - s.from);
  if (s?.kind === "twisted") return nearly(s.wheels, run.locked);
  return s?.kind === "tale" && off === 1 && run.earned > 0;
}

/** The truth bomb goes off: what it adds, with no multiplier, and a sphere lit again whatever the streak, so nobody who cracks The Big One crashes. */
export function boom(run: Run): { run: Run; points: number; relit: number | null } {
  const points = bombPays(run.part ?? { asked: SCORE.bossAsks, hits: 0 });
  const relit = nextLit(run.lit);
  return { run: { ...run, score: run.score + points, lit: relit === null ? run.lit : litAgain(run.lit, relit) }, points, relit };
}

/** The Big One done, with the bomb on it. */
export function blown(run: Run): Run {
  const b = boom(run);
  const early = (run.part?.asked ?? SCORE.bossAsks) < SCORE.bossAsks;
  return stopDone(b.run, { ok: true, points: (run.part?.points ?? 0) + b.points, hits: run.part?.hits ?? 0, ...(early ? { early } : {}) });
}

/** A dial locked in at the stop you're at. */
export const lockIn = (run: Run, n: number): Run => ({ ...run, locked: [...run.locked, n] });

/** The stop is done: its mark kept, with what it had paid before it was over, and on to the next. */
export function stopDone(run: Run, mark: Omit<Mark, "id" | "kind">): Run {
  const s = run.stops[run.at];
  if (!s) return run;
  const gold = isStarred(run) ? { gold: true } : null;
  const [said] = run.locked;
  const stuck = s.kind === "claim" && said ? { stuck: (said === SAID.troo) === (mark.ok === s.troo) } : null;
  return { ...run, at: run.at + 1, marks: [...run.marks, { id: s.id, kind: s.kind, ...mark, points: mark.points + run.earned, ...gold, ...stuck }], part: null, earned: 0, locked: [] };
}

/**
 * The run to keep the moment an answer is given (`run`: what `answer` made of it): already past this
 * stop, so leaving before flying on loses nothing, and an answer that's been seen can't be given
 * again. The Big One has three questions: until the last of them it's kept where it is, partway, and
 * the last one decides: right, and the bomb goes off; wrong, and it's a dud, whatever came before.
 * `off`: for Time Warp and Ballpark, how far off (`Mark`).
 */
export function afterAnswer(run: Run, ok: boolean, points: number, off?: number): Run {
  if (run.stops[run.at]?.kind !== "boss") return stopDone(run, off === undefined ? { ok, points } : { ok, points, off });
  const p = run.part;
  if (!p || p.asked < SCORE.bossAsks) return run;
  return ok ? blown(run) : stopDone(run, { ok: false, points: p.points, hits: p.hits });
}

export const landed = (run: Run) => run.at >= run.stops.length;

export const spheresLit = (run: Pick<Run, "lit">) => run.lit.filter(Boolean).length;

/** The points the spheres still lit add on landing. */
export function sphereBonus(run: Run): number {
  return spheresLit(run) * SCORE.sphere;
}

/** The flight's final score. */
export function finalScore(run: Run): number {
  return run.score + sphereBonus(run);
}

/** The most stories right in a row (The Big One is one story, however many questions it asks). */
export function inARow(marks: readonly Pick<Mark, "ok">[]): number {
  let n = 0;
  let most = 0;
  for (const m of marks) {
    n = m.ok ? n + 1 : 0;
    most = Math.max(most, n);
  }
  return most;
}

/** Whether nothing at all got past you: every stop right, and every question of The Big One. */
export function perfect(run: Pick<Run, "marks">): boolean {
  return run.marks.every((m) => m.ok && (m.hits === undefined || m.hits === SCORE.bossAsks));
}

// Rush.

export const RUSH = {
  ms: 60_000,
  misses: 3,
  /** Points for each right one, before the multiplier. */
  point: 50,
  /** A right answer adds a little time, a wrong one takes some (ms). */
  gainMs: 700,
  loseMs: 2000,
  /** Fewer than this many claims isn't a Rush. */
  least: 12,
} as const;

/** How long Rush holds a joke `letters` long, its clock standing still (ms): just long enough to read when you were right, longer to take in when you weren't. (A touch goes on at once.) */
export function jokeMs(letters: number, ok: boolean): number {
  return ok ? 800 + letters * 34 : 1150 + letters * 38;
}

/** The ones to tell people: the hardest to believe first, and of those the ones that really happened. */
export function wildest(claims: readonly Claim[], n = 3): Claim[] {
  return claims
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.level - a.c.level || Number(b.c.troo) - Number(a.c.troo) || a.i - b.i)
    .slice(0, n)
    .map(({ c }) => c);
}

/** Whether there are enough short claims for a Rush. */
export function canRush(deck: Deck): boolean {
  return deck.claims.length >= RUSH.least;
}

export interface RushRun {
  right: number;
  wrong: number;
  streak: number;
  longest: number;
  score: number;
  /** The claims missed, in order, and all those answered, as they were told (`tellingOf`). */
  missed: string[];
  answered: { id: string; ok: boolean }[];
  /** The one the time ran out on: told all the same, neither right nor wrong. */
  late?: string;
}

export const startRush = (): RushRun => ({ right: 0, wrong: 0, streak: 0, longest: 0, score: 0, missed: [], answered: [] });

/** The time has run out on `claim`, which is told all the same. */
export const rushLate = (r: RushRun, claim: Pick<Claim, "id" | "flipped" | "said">): RushRun => ({ ...r, late: tellingOf(claim) });

/** A Rush answer: 50 points times the streak's multiplier (one step for every three in a row, up to ×5). */
export function rushAnswer(r: RushRun, claim: Pick<Claim, "id" | "troo" | "flipped" | "said">, said: boolean): { run: RushRun; ok: boolean; points: number; times: number } {
  const ok = said === claim.troo;
  const answered = [...r.answered, { id: tellingOf(claim), ok }];
  if (!ok) return { run: { ...r, wrong: r.wrong + 1, streak: 0, missed: [...r.missed, tellingOf(claim)], answered }, ok, points: 0, times: 1 };
  const streak = r.streak + 1;
  const times = rushTimes(streak);
  const points = RUSH.point * times;
  return { run: { ...r, right: r.right + 1, streak, longest: Math.max(r.longest, streak), score: r.score + points, answered }, ok, points, times };
}

export function rushTimes(streak: number): number {
  return Math.min(5, 1 + Math.floor(streak / 3));
}

export const rushOver = (r: RushRun) => r.wrong >= RUSH.misses;

/** Whether the answer that took the score from `before` to `after` took it past the `best` so far. (The first time there's none to pass.) */
export const passes = (best: number, before: number, after: number): boolean => best > 0 && before <= best && after > best;

/** Which tricks a deck's stories use, for the "spot the trick" count. */
export function trickOf(s: Story): Trick | null {
  return s.kind === "claim" || s.kind === "fishy" ? (s.trick ?? null) : s.kind === "trio" ? s.trick : null;
}
