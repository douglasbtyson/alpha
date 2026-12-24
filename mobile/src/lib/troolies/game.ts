/**
 * Troolies' rules: points, the streak, the three spheres, and how far a flight has got
 * (docs/troolies.md). No React Native imports, so it is unit-tested.
 */
import { paysOn, type PlanetId } from "./days";
import { storiesOf } from "./deck";
import type { Claim, Deck, StopKind, Story, Topic, Trick } from "./types";

export const SPHERES = 3;

export const SCORE = {
  /** Troo or Lie: right, and the most a quick answer adds. */
  claim: 100,
  claimQuick: 50,
  /** Pop the Lie. */
  trio: 200,
  trioQuick: 100,
  /** Time Warp: the most for being close, and for the exact year. */
  warp: 300,
  warpExact: 500,
  /** The Big One: each question; and what the truth bomb adds as it goes off, and what it adds after all three right. */
  boss: 150,
  bomb: 300,
  bombAll: 900,
  /** The Big One's questions. The first two both right, and the bomb can be thrown without the last. */
  bossAsks: 3,
  /** The gold star, by how many Troo or Lies you've held it past: right, it adds this, whatever the streak; wrong, it burns. */
  star: [400, 700, 1000, 1500],
  /** Seeing through one of Oo's bluffs. */
  bluff: 300,
  /** Each sphere still lit at the end. */
  sphere: 500,
  /** This many right in a row lights a sphere again. */
  relight: 3,
  /** The quickness bonus starts to drain after a moment to read (ms), and is gone this long after that. */
  readMs: 2600,
  drainMs: 11_000,
} as const;

/** What a streak multiplies points by: ×1, then ×2 from two in a row, up to ×5. On the Moon it climbs twice as fast. */
export function multiplier(streak: number, planet: PlanetId | null = null): number {
  return Math.min(5, 1 + Math.floor(Math.max(0, streak) / (planet === "moon" ? 1 : 2)));
}

/** How much of the quickness bonus is left (1-0) `ms` after the question could be read. Longer questions get longer to read. */
export function quickness(ms: number, letters = 60): number {
  const read = SCORE.readMs + Math.max(0, letters - 60) * 28;
  return Math.max(0, Math.min(1, 1 - (ms - read) / SCORE.drainMs));
}

/** Points for a Time Warp guess `off` years from the answer on a dial `span` years wide. */
export function warpPoints(off: number, span: number): number {
  const d = Math.abs(off);
  if (d === 0) return SCORE.warpExact;
  return Math.round((SCORE.warp * Math.max(0, 1 - d / (span * 0.4))) / 10) * 10;
}

/** How many years off still counts as a hit, on a dial `span` years wide: a tenth of it, and never less than 2. */
export function warpReach(span: number): number {
  return Math.max(2, Math.round(span * 0.1));
}

/** Near enough to keep the streak and the spheres. */
export function warpClose(off: number, span: number): boolean {
  return Math.abs(off) <= warpReach(span);
}

/** One answer on a flight. */
export interface Mark {
  id: string;
  kind: StopKind;
  ok: boolean;
  /** Points it earned, multiplier included. */
  points: number;
  /** For The Big One, how many of its three questions were right. */
  hits?: number;
  /** For Time Warp, how many years off. */
  off?: number;
  /** The gold star was on it. */
  gold?: boolean;
}

export type Mode = "daily" | "free";

/** Something Oo whispers about a Troo or Lie: which stop it's at, and whether it's a bluff. */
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
  /** The stop the gold star was put on; null while it's still in hand. */
  star: number | null;
  /** The planet it's on, with what's different there (days.ts); null on the very first flight, which has nothing extra. */
  planet: PlanetId | null;
  /** Oo's tips. */
  tips: Tip[];
  /** The kind of lie you're after: there's one hidden on it. Or the corner of the sky it's off to. (Only said as it sets off, so neither is kept.) */
  hunt?: Trick;
  topic?: Topic;
}

export function startRun(mode: Mode, day: string, stops: Story[], planet: PlanetId | null = null, tips: Tip[] = []): Run {
  return { mode, day, stops, at: 0, lit: [true, true, true], streak: 0, longest: 0, charge: 0, score: 0, marks: [], part: null, star: null, planet, tips };
}

/** The dark: every sphere is out, or it's the dark side of the Moon. */
export const isDark = (run: Pick<Run, "lit" | "planet">): boolean => run.planet === "moon" || !run.lit.some(Boolean);

/**
 * Oo's tips for a flight: one, on a Troo or Lie after the first, as likely a bluff as not. On the Sun
 * there's one on every Troo or Lie, some of them bluffs and some not. `rand` decides: from the date,
 * so everyone's day has the same ones.
 */
export function tipsFor(stops: readonly Story[], planet: PlanetId | null, rand: () => number): Tip[] {
  const claims = stops.flatMap((s, i) => (s.kind === "claim" ? [i] : []));
  if (planet !== "sun") {
    const later = claims.slice(1);
    const at = later[Math.floor(rand() * later.length)];
    return at === undefined ? [] : [{ at, bluff: rand() < 0.5 }];
  }
  const tips = claims.map((at) => ({ at, bluff: rand() < 0.5 }));
  const odd = tips.length > 1 && tips.every((t) => t.bluff === tips[0]!.bluff) ? Math.floor(rand() * tips.length) : -1;
  return tips.map((t, i) => (i === odd ? { ...t, bluff: !t.bluff } : t));
}

/** Oo's tip on the stop you're at, if there's one. */
export const tipOn = (run: Pick<Run, "tips" | "at">): Tip | null => run.tips.find((t) => t.at === run.at) ?? null;

type Held = Pick<Run, "planet" | "stops" | "at">;
const heldPast = (run: Held) => run.stops.slice(0, run.at).filter((s) => s.kind === "claim").length;
const starAfter = (run: Held, past: number) => SCORE.star[Math.max(0, Math.min(past, SCORE.star.length - 1))]! * (run.planet === "saturn" ? 2 : 1);

/** What the gold star adds where you're at: more for every Troo or Lie it was held past, and twice as much on Saturn. */
export const starWorth = (run: Held): number => starAfter(run, heldPast(run));

/** What it added at the Troo or Lie before (at the first, the same): it can be seen to grow. */
export const starWas = (run: Held): number => starAfter(run, heldPast(run) - 1);

/** Whether the truth bomb is armed: The Big One's first two are both right. It can be thrown now, or kept for one more. */
export const armed = (run: Pick<Run, "part">): boolean => run.part?.asked === SCORE.bossAsks - 1 && run.part.hits === run.part.asked;

/** What the truth bomb adds as it goes off, with `hits` of The Big One's questions right. */
export const bombPays = (hits: number): number => (hits === SCORE.bossAsks ? SCORE.bombAll : SCORE.bomb);

/**
 * A flight under way with a story you're out to find on board: in place of the next of its kind still
 * to come, or as one stop more. (The Big One, once begun, is finished first.) With `rand` it's hidden:
 * in place of one of those after the next, if there are any.
 */
export function aboard(run: Run, story: Story, rand?: () => number): Run {
  if (run.stops.some((s, i) => i >= run.at && s.id === story.id)) return run;
  const from = run.at + (run.part ? 1 : 0);
  const spots = run.stops.flatMap((s, i) => (i >= from && s.kind === story.kind ? [i] : []));
  const at = (rand && spots.length > 1 ? spots[1 + Math.floor(rand() * (spots.length - 1))] : spots[0]) ?? -1;
  if (at >= 0) return { ...run, stops: run.stops.map((s, i) => (i === at ? story : s)) };
  return { ...run, stops: [...run.stops.slice(0, from), story, ...run.stops.slice(from)], tips: run.tips.map((t) => (t.at < from ? t : { ...t, at: t.at + 1 })) };
}

/**
 * The gold star: one a flight, to put on the Troo or Lie you're surest of before you answer it. This
 * says whether it can go on the stop you're at.
 */
export const canStar = (run: Run) => run.star === null && run.stops[run.at]?.kind === "claim";

/** Whether no later stop could have the star: it's now or never. */
export const lastStar = (run: Run) => !run.stops.some((s, i) => i > run.at && s.kind === "claim");

/** The star put on the stop you're at, or taken back while that one isn't answered. */
export function withStar(run: Run, on: boolean): Run {
  if (on) return canStar(run) ? { ...run, star: run.at } : run;
  return run.star === run.at && run.marks.length <= run.at ? { ...run, star: null } : run;
}

/** What an answer did, for the screen to show. */
export interface Outcome {
  run: Run;
  /** All it earned: the multiplier and the star's points included. */
  points: number;
  times: number;
  /** How many times over the day's planet paid for it: 1 when it wasn't its kind of thing. */
  pays: number;
  /** The gold star was on it. */
  gold: boolean;
  /** Right, against what Oo whispered: its bluff called. */
  called: boolean;
  /** The sphere it put out or lit again (0-2), if it did. */
  lost: number | null;
  relit: number | null;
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

/** One right or wrong answer's effect on the streak, the spheres and the score. `worth`: its points before the multiplier. A wrong one earns nothing. */
export function answer(run: Run, ok: boolean, worth: number): Outcome {
  const gold = run.star === run.at;
  if (!ok) {
    const lost = nextOut(run.lit);
    const lit = run.lit.map((v, i) => v && i !== lost) as Run["lit"];
    return { run: { ...run, lit, streak: 0, charge: 0, part: partAfter(run, false, 0) }, points: 0, times: 1, pays: 1, gold, called: false, lost, relit: null };
  }
  const times = multiplier(run.streak + 1, run.planet);
  const pays = paysOn(run.planet, run.stops[run.at]);
  const called = !!tipOn(run)?.bluff;
  const points = Math.round(worth * times * pays) + (gold ? starWorth(run) : 0) + (called ? SCORE.bluff : 0);
  const streak = run.streak + 1;
  let charge = run.charge + 1;
  let relit: number | null = null;
  let lit = run.lit;
  if (charge >= SCORE.relight) {
    relit = nextLit(lit);
    if (relit !== null) {
      lit = litAgain(lit, relit);
      charge = 0;
    }
  }
  return { run: { ...run, lit, streak, charge, longest: Math.max(run.longest, streak), score: run.score + points, part: partAfter(run, true, points) }, points, times, pays, gold, called, lost: null, relit };
}

/** The truth bomb goes off: what it adds, with no multiplier, and a sphere lit again whatever the streak, so nobody who cracks The Big One crashes. */
export function boom(run: Run): { run: Run; points: number; relit: number | null } {
  const points = bombPays(run.part?.hits ?? 0);
  const relit = nextLit(run.lit);
  return { run: { ...run, score: run.score + points, lit: relit === null ? run.lit : litAgain(run.lit, relit) }, points, relit };
}

/** The Big One done, with the bomb on it. */
export function blown(run: Run): Run {
  const b = boom(run);
  return stopDone(b.run, { ok: true, points: (run.part?.points ?? 0) + b.points, hits: run.part?.hits ?? 0 });
}

/** The stop is done: its mark kept, and on to the next. */
export function stopDone(run: Run, mark: Omit<Mark, "id" | "kind">): Run {
  const s = run.stops[run.at];
  if (!s) return run;
  const gold = run.star === run.at ? { gold: true } : null;
  return { ...run, at: run.at + 1, marks: [...run.marks, { id: s.id, kind: s.kind, ...mark, ...gold }], part: null };
}

/**
 * The run to keep the moment an answer is given (`run`: what `answer` made of it): already past this
 * stop, so leaving before flying on loses nothing, and an answer that's been seen can't be given
 * again. The Big One has three questions: until the last of them it's kept where it is, partway, and
 * the last one decides: right, and the bomb goes off; wrong, and it's a dud, whatever came before.
 * `off`: for Time Warp, how many years off.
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

/** One line on how the flight went, warm however it went. */
export function verdictOn(run: Run): string {
  const lit = spheresLit(run);
  if (perfect(run)) return "Perfect flight. Nothing got past you.";
  if (lit === 3) return "All three spheres lit. Smooth landing.";
  if (lit === 2) return "Strong flight. The lies are nervous.";
  if (lit === 1) return "A bumpy ride, and you landed it.";
  return "The lies flew well today. Now you know their moves.";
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
  /** The claims missed, in order, and all those answered. */
  missed: string[];
  answered: { id: string; ok: boolean }[];
}

export const startRush = (): RushRun => ({ right: 0, wrong: 0, streak: 0, longest: 0, score: 0, missed: [], answered: [] });

/** A Rush answer: 50 points times the streak's multiplier (one step for every three in a row, up to ×5). */
export function rushAnswer(r: RushRun, claim: Pick<Claim, "id" | "troo">, said: boolean): { run: RushRun; ok: boolean; points: number; times: number } {
  const ok = said === claim.troo;
  const answered = [...r.answered, { id: claim.id, ok }];
  if (!ok) return { run: { ...r, wrong: r.wrong + 1, streak: 0, missed: [...r.missed, claim.id], answered }, ok, points: 0, times: 1 };
  const streak = r.streak + 1;
  const times = rushTimes(streak);
  const points = RUSH.point * times;
  return { run: { ...r, right: r.right + 1, streak, longest: Math.max(r.longest, streak), score: r.score + points, answered }, ok, points, times };
}

export function rushTimes(streak: number): number {
  return Math.min(5, 1 + Math.floor(streak / 3));
}

export const rushOver = (r: RushRun) => r.wrong >= RUSH.misses;

/** Which tricks a deck's stories use, for the "spot the trick" count. */
export function trickOf(s: Story): Trick | null {
  return s.kind === "claim" ? (s.trick ?? null) : s.kind === "trio" ? s.trick : null;
}

/** How many stories there are to uncover. */
export function deckSize(deck: Deck): number {
  return storiesOf(deck).length;
}
