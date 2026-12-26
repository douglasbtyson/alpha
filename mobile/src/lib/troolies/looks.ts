/**
 * Oo's looks (docs/troolies.md): something silly to wear for each trick you learn to catch, for a few
 * feats, and for the season. What each one takes, which are earned, and which one Oo has on. No React
 * Native imports, so it is unit-tested; Wear.tsx draws them.
 */
import { planetsSeen } from "./days";
import { daysBetween } from "./flight";
import type { Progress } from "./progress";
import { TRICKS } from "./tricks";
import type { Trick } from "./types";

export type LookId =
  // One for each trick.
  | "paper" | "specs" | "third" | "nose" | "patch" | "beanie" | "stache" | "lashes" | "tall" | "bait"
  // For things you do, and the time of year.
  | "cap" | "monocle" | "flames" | "crown" | "moon" | "rings" | "helmet" | "sleuth" | "santa" | "party";

/** What the looks go by. */
export type Counted = Pick<Progress, "tricks" | "days" | "flights" | "perfects" | "exacts" | "streak" | "best" | "met" | "looks">;

export interface Look {
  id: LookId;
  name: string;
  /** What Oo has to say about it. */
  line: string;
  /** The trick it's for: catch `goal` of it; and what Oo gets for it, in plain words. */
  trick?: Trick;
  prize?: string;
  /** What it takes, for one that isn't about a trick; and whether only the best try counts, not all of them together. */
  how?: string;
  best?: boolean;
  goal: number;
  /** How far along you are. */
  have(p: Counted): number;
  /** The days it's out (month and day, first and last): Oo has it on by itself then, and a flight landed on one of them keeps it. */
  days?: [from: string, to: string];
  /** How far it reaches above Oo, in shares of an eye's height: room to leave for it. */
  up: number;
  /** How much of Oo has to show for it to be seen, when Oo peeks over something: 1 is its whole height, a mustache takes more. */
  show?: number;
}

/** How far the wide ones reach out to Oo's left, in shares of an eye's height: whatever stands next to it keeps that far away. */
const BESIDE: Partial<Record<LookId, number>> = { rings: 0.53, moon: 0.39, helmet: 0.24, lashes: 0.15, specs: 0.1, stache: 0.07, flames: 0.06 };
export const besideOf = (id: LookId | null): number => (id && BESIDE[id]) || 0;

/** How much of Oo shows as it peeks over something, unless what it wears needs more. */
export const PEEK = 0.84;

const forTrick = (trick: Trick, goal: number, id: LookId, up: number, prize: string, name: string, line: string, show?: number): Look => ({ id, name, line, prize, trick, goal, have: (p) => p.tricks[trick]?.[0] ?? 0, up, show });

/**
 * One for each trick, in the tricks' own order. The rarer a trick is among the stories, the fewer it
 * takes, but for the commonest of all, which is there to earn first. Flying a few kinds of players
 * through the deck, one new look comes about every other day in the first week, and the last of them
 * after about two months of daily flights (two weeks for someone who plays all day).
 */
export const TRICK_LOOKS: readonly Look[] = [
  forTrick("old", 2, "paper", 0.68, "a paper hat", "Yesterday’s Paper", "All the news that’s fit to wear."),
  forTrick("swapped", 4, "specs", 0.02, "3D glasses", "3D Specs", "So that’s what was in the picture.", 1.02),
  forTrick("ai", 6, "third", 0.66, "a third eye", "One Eye Too Many", "AI does love to add extras."),
  forTrick("joke", 4, "nose", 0, "a clown nose", "The Honker", "It was a joke. Honk.", 1),
  forTrick("half", 3, "patch", 0.06, "an eye patch", "Half the Picture", "There’s always another side.", 0.97),
  forTrick("numbers", 3, "beanie", 0.7, "a propeller hat", "The Bean Counter", "Does its own math."),
  forTrick("quote", 3, "stache", 0, "a mustache", "Curly Quotes", "“I never said that.”", 1.22),
  forTrick("madeup", 2, "lashes", 0.22, "big lashes", "All Made Up", "Woke up like this. Allegedly.", 1.08),
  forTrick("stretched", 5, "tall", 1.3, "a very tall hat", "The Tall Tale", "Taller every time you tell it."),
  forTrick("scam", 2, "bait", 0.44, "a fishing hat", "Gone Phishing", "Not biting.", 1.2),
];

/** The rest: things you do, and the time of year. */
export const FEAT_LOOKS: readonly Look[] = [
  { id: "cap", name: "First Wings", line: "Every pilot starts somewhere.", how: "Land your first flight.", goal: 1, have: (p) => p.flights, up: 0.4 },
  { id: "monocle", name: "On the Dot", line: "Precisely, old chap.", how: "Land a Time Warp on the exact year.", goal: 1, have: (p) => p.exacts, up: 0.28, show: 1.24 },
  { id: "flames", name: "Hot Streak", line: "Too fast for the lies.", how: "Get 15 right in one Rush.", best: true, goal: 15, have: (p) => p.best.rushRight, up: 0.95 },
  { id: "crown", name: "Nothing Gets By", line: "Royally hard to fool.", how: "Land a perfect flight.", goal: 1, have: (p) => p.perfects, up: 0.62 },
  { id: "moon", name: "In Orbit", line: "Always comes back around.", how: "Fly 3 days in a row.", best: true, goal: 3, have: (p) => p.streak.best, up: 0.16 },
  { id: "rings", name: "Grand Tour", line: "Seven days, seven planets.", how: "Fly on all seven days of the week.", goal: 7, have: (p) => planetsSeen(p.days).size, up: 0.02 },
  { id: "helmet", name: "Deep Space", line: "In space, nobody hears you fib.", how: "Uncover 150 stories.", goal: 150, have: (p) => Object.keys(p.met).length, up: 0.76, show: 1.2 },
  { id: "sleuth", name: "Case Closed", line: "Knows every trick in the book.", how: "Earn the look for all ten tricks.", goal: TRICK_LOOKS.length, have: (p) => TRICK_LOOKS.filter((k) => p.looks.includes(k.id)).length, up: 0.58, show: 1.1 },
  { id: "santa", name: "Checking It Twice", line: "Naughty, nice, or troo?", how: "Land a flight December 18 to 26.", goal: 1, have: (p) => (p.looks.includes("santa") ? 1 : 0), days: ["12-18", "12-26"], up: 0.56 },
  { id: "party", name: "3, 2, Troo!", line: "Same time next year?", how: "Land a flight December 30 to January 2.", goal: 1, have: (p) => (p.looks.includes("party") ? 1 : 0), days: ["12-30", "01-02"], up: 1.15 },
];

export const LOOKS: readonly Look[] = [...TRICK_LOOKS, ...FEAT_LOOKS];
const BY_ID = new Map(LOOKS.map((k) => [k.id, k]));
export const lookOf = (id: LookId): Look => BY_ID.get(id)!;
export const isLook = (id: unknown): id is LookId => BY_ID.has(id as LookId);
/** The look a trick earns. */
export const lookFor = (trick: Trick): Look => TRICK_LOOKS.find((k) => k.trick === trick)!;

/** Whether a look is out on `day` ("2026-12-24"): its days may run over New Year's. */
export function inItsDays(k: Pick<Look, "days">, day: string): boolean {
  if (!k.days) return false;
  const at = day.slice(5);
  const [from, to] = k.days;
  return from <= to ? at >= from && at <= to : at >= from || at <= to;
}

/** The season's look on `day`, if there is one. */
export const seasonLook = (day: string): LookId | null => FEAT_LOOKS.find((k) => inItsDays(k, day))?.id ?? null;

/**
 * What Oo has on. The one you chose ("none": nothing, by choice), if you did; else it dresses itself:
 * in the season's, unless something new has been earned since the season began, and otherwise in the
 * newest you've earned (last season's hat only in its own days).
 */
export function wornOn(p: Pick<Progress, "wear" | "looks" | "lastLook">, day: string): LookId | null {
  if (p.wear) return p.wear === "none" ? null : p.wear;
  const season = seasonLook(day);
  if (season && !(p.lastLook && inItsDays(lookOf(season), p.lastLook) && daysBetween(p.lastLook, day) < 30)) return season;
  return [...p.looks].reverse().find((id) => !lookOf(id).days || inItsDays(lookOf(id), day)) ?? null;
}

/** A look chosen by hand; null: whatever the season brings, whatever was earned since it began. */
export function dressed(p: Progress, id: LookId | "none" | null): Progress {
  return { ...p, wear: id, lastLook: id ? p.lastLook : null };
}

/**
 * Whatever has just been earned is kept. Oo puts the last of it on by itself, unless you've chosen
 * what it wears (`wornOn`): that stays on.
 * `day`: the day it happened (null: some time before now); `landed`: a flight landed on it, which
 * keeps the season's look. The same progress when there's nothing new.
 */
export function withLooks(p: Progress, day: string | null, landed = false): Progress {
  let looks = p.looks;
  for (const k of LOOKS) {
    if (looks.includes(k.id)) continue;
    // (The looks just added count toward the one for having all ten.)
    if (k.have({ ...p, looks }) >= k.goal || (landed && day && inItsDays(k, day))) looks = [...looks, k.id];
  }
  return looks === p.looks ? p : { ...p, looks, lastLook: day };
}

/** The looks `after` has that `before` didn't, in the order they came. */
export function newLooks(before: Pick<Progress, "looks">, after: Pick<Progress, "looks">): LookId[] {
  return after.looks.filter((id) => !before.looks.includes(id));
}

/**
 * Whether the title screen says there's a new look: on the day it came, and for as long as it takes when
 * you've picked what Oo wears yourself, or you'd never see it. (Otherwise Oo has it on the next morning, and
 * a tag that says so for days is a tag nobody reads.)
 */
export const tellsOfLook = (p: Pick<Progress, "looks" | "seen" | "lastLook" | "wear">, day: string): boolean => p.looks.length > p.seen && (p.lastLook === day || Boolean(p.wear));

/** How far along a look is: at most its goal. */
export function lookProgress(k: Look, p: Counted): { have: number; goal: number; earned: boolean } {
  const earned = p.looks.includes(k.id);
  return { have: earned ? k.goal : Math.min(k.goal, k.have(p)), goal: k.goal, earned };
}

/** The look you're nearest to: of the ones you've begun, the fewest to go, then the furthest along; one not begun only if there are none. Not the season's, which come by themselves. */
export function nextLook(p: Counted): { look: Look; left: number } | null {
  const all = LOOKS.filter((k) => !k.days && !p.looks.includes(k.id)).map((look) => {
    const { have, goal } = lookProgress(look, p);
    return { look, left: goal - have, begun: have > 0, share: have / goal };
  });
  const [first] = all.sort((a, b) => Number(b.begun) - Number(a.begun) || a.left - b.left || b.share - a.share);
  return first ? { look: first.look, left: first.left } : null;
}

/** What `n` lies of a kind are called: "scam", "half-truths", "pieces of old news". */
const lies = (t: Trick, n: number) => (n === 1 ? TRICKS[t].one : t === "old" ? "pieces of old news" : t === "scam" ? "scams" : TRICKS[t].many);

/** What it still takes, in a line. */
export function toEarn(k: Look, p: Counted): string {
  const { have, goal } = lookProgress(k, p);
  const left = goal - have;
  if (k.trick) return `Catch ${left}${have ? " more" : ""} ${lies(k.trick, left)}.`;
  // (Its words hold together, so the number is never alone on a line.)
  return goal > 1 && have ? `${k.how} ${`${k.best ? "Best so far:" : "So far:"} ${have}.`.replace(/ /g, "\u00a0")}` : k.how!;
}

/**
 * Oo with a hat on, in the room it had without one: how big its eyes can be so the hat still fits,
 * with `room` points free above them, and how far down they move.
 */
export function fitted(eye: number, up: number, room: number): { eye: number; down: number } {
  const size = Math.min(eye, (eye + room) / (1 + up));
  return { eye: size, down: eye - size };
}
