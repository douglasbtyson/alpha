import type { Layout } from "../../lib/troolies/layout";
import type { PlanetId } from "../../lib/troolies/days";
import type { Outcome, Part } from "../../lib/troolies/game";
import type { Story, Trick } from "../../lib/troolies/types";
import type { Told } from "./Whisper";

/** Where on the screen points come up, and how long after (ms): as whatever won them hits. */
export interface Spot {
  x: number;
  y: number;
  after?: number;
}

/** What every kind of stop is given, and tells the game. */
export interface RoundProps<S extends Story> {
  story: S;
  /** What the day is called, when this is the day's own story (calendar.ts). */
  tag: string | null;
  l: Layout;
  still: boolean;
  /** The first time this kind of stop is met: how it's played is shown. */
  hint: boolean;
  /** The last stop of the flight. */
  last: boolean;
  /** A gold star: `hand` while one can go on this answer, `on` once it's there; null where none can. */
  star: "hand" | "on" | null;
  /** The first one you've ever had, at the first stop it could go on: what it is is told. */
  newStar: boolean;
  /** What's said where there are too few later stops for the stars in hand: it's now or never. */
  lastStar: string | null;
  /** What it adds to a right answer, and what it added at the Troo or Lie before. */
  starPays: number;
  starWas: number;
  onStar(on: boolean): void;
  /** What a right answer here is multiplied by, 1 to 5: how hot your streak is. */
  heat: number;
  /** The planet it's on, if it's on one. */
  planet: PlanetId | null;
  /** How dark it is as this stop begins, 0 to 1: all the way with every sphere out, while Oo lights the way. */
  gloom: number;
  /** One of your first flights: what's going on is still explained. */
  early: boolean;
  /** When it fooled you ("on Dec 28"), if you haven't won it back since. */
  rematch: string | null;
  /** You've met it before, on any day; and the last time ("Dec 28"). */
  had: boolean;
  heard: string | null;
  /** Whether Oo can be asked about it, and the first time ever that it can. What it whispered, once it has been. */
  ask: boolean;
  newAsk: boolean;
  onAsk(): void;
  tip: Told | null;
  /** Oo will stop your answer here and ask if you're sure. */
  sure: boolean;
  /** The Big One, left partway and picked up again. */
  part: Part | null;
  /** A dial locked in and left while it was running on to its answer: what was locked in. And one being locked in, which is kept at once. */
  locked: readonly number[];
  /** `pays`: what that earns on the spot, before the streak: a lie caught in a Tall Tale. What it came to is handed back. */
  onLock(n: number, pays?: { worth: number; at: Spot }): number;
  /** Whether the flight has just been left with the ✕: an answer that's kept (`onLock`) but still on its way to being told waits until you're back, or it would count without ever being seen. */
  gone(): boolean;
  /**
   * An answer, and what it's worth before the streak: the score, the spheres and the streak follow,
   * and it's kept at once. `off`: for Time Warp, how many years off. The points handed back are the
   * whole stop's, with what it had paid before.
   */
  onAnswer(ok: boolean, worth: number, at: Spot, off?: number): Outcome;
  /** The truth bomb goes off, and The Big One is done. What it adds. */
  onBoom(at: Spot): number;
  /** The whole screen shakes: something hit it. */
  onShake(): void;
  /** A trick met often enough that how it works needn't be told again (unless it fools you). */
  knows(trick: Trick): boolean;
  /** Read, and flying on. */
  onDone(): void;
}

/** A number that stays the same for one story: how its confetti flies. */
export function seedOfId(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n;
}
