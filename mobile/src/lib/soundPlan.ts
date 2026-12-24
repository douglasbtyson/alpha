/**
 * troonooz's sounds (the owner asked for them in December 2026): a low, ethereal, starship-like hum
 * in the background while the app is open; a soft pulsing while a review is in progress, with a boop
 * when it's done; a soft circuit zap when a screen is tapped; and, since mid-December 2026, a futuristic zap (the
 * warp) when you go to a new screen and a whoosh when a screen expands or minimizes. Since later that month
 * the six are one starship (the owner found them cartoony and asked for sounds that belong together, like a Star
 * Trek ship's): all built on the same engine note by scripts/make-sounds.py, the warp an engine surge and the
 * whoosh, which keeps its name, a low, deep machine hum in place of rushing air. What should be playing, worked out
 * here with no React Native imports, so it is unit-tested; lib/sound.ts plays it.
 */
import type { ActiveJob } from "./types";

/**
 * How loud each sound plays (0–1 of the iPhone's volume), all kept low, and how long the two that loop
 * take to fade in and out (ms). Every level is a quarter of what it was until December 18, 2026: the owner asked
 * that day for all sounds at 50% of their volume, and later that day for half of that again. The next day the owner
 * asked for the background hum at 30% of that (0.07 → 0.021).
 */
export const SOUND = {
  hum: 0.021,
  pulse: 0.085,
  boop: 0.1125,
  zap: 0.075,
  warp: 0.09,
  whoosh: 0.105,
  // Troolies' six (docs/troolies.md): right, wrong, the beams from Oo's eyes, something bursting, a flight well flown, and the golden bubble.
  right: 0.1,
  wrong: 0.1,
  beam: 0.085,
  burst: 0.12,
  win: 0.115,
  gold: 0.1,
  humFadeMs: 1500,
  pulseFadeMs: 500,
  /** How often a fade steps (ms). */
  stepMs: 60,
} as const;

export type Loop = "hum" | "pulse";
/** The game's own sounds (docs/troolies.md): played only while Troolies is open. A right answer has five, a step higher for each step of the streak. */
export type GameSound = "right" | "wrong" | "beam" | "burst" | "win" | "gold";
export type GameClip = Exclude<GameSound, "right"> | `right${1 | 2 | 3 | 4 | 5}`;
/** The short sounds: the boop (a review is done), the zap (a tap), the warp (going to a new screen) and the whoosh (a screen expands or minimizes); and Troolies'. */
export type Short = "boop" | "zap" | "warp" | "whoosh" | GameClip;

/** Which of the game's files a sound is, `times` being what the streak multiplies by (1-5). */
export function gameClip(name: GameSound, times = 1): GameClip {
  return name === "right" ? `right${Math.max(1, Math.min(5, Math.round(times))) as 1 | 2 | 3 | 4 | 5}` : name;
}

/** How loud a short sound or a loop plays (0-1 of the iPhone's volume). */
export function levelOf(name: Loop | Short): number {
  return name.startsWith("right") ? SOUND.right : SOUND[name as Loop | "boop" | "zap" | "warp" | "whoosh" | Exclude<GameSound, "right">];
}

/** A whoosh this recent (ms; screens take twice as long to open since the owner asked for slower animations) stands for the change of screen that follows it: no warp on top of it. */
export const WHOOSH_COVERS_MS = 3000;

/**
 * Whether arriving on a new screen plays the warp (the owner asked for a futuristic zap when
 * navigating to a new screen in December 2026): not when a screen has just expanded or minimized to
 * get there (a review popping out of its row, or going back into it), which has its own whoosh.
 */
export function warpsOnArrival(lastWhooshAt: number, now: number): boolean {
  return now - lastWhooshAt > WHOOSH_COVERS_MS;
}

/**
 * Which of the looping sounds should be playing: the hum whenever troonooz is open and on screen,
 * the pulse while a review is in progress as well; neither with Sounds turned off in Settings or
 * with the app in the background.
 */
export function loopsFor(state: { on: boolean; active: boolean; running: boolean }): Record<Loop, boolean> {
  const playing = state.on && state.active;
  return { hum: playing, pulse: playing && state.running };
}

/**
 * Whether a review that was in progress has just finished with a result (a new review, or one
 * reviewed before): time for the boop. Not for one that failed or was cancelled, nor for reviews
 * already finished when the list first arrived.
 */
export function finishedSince(before: readonly Pick<ActiveJob, "id" | "status">[], now: readonly Pick<ActiveJob, "id" | "status">[]): boolean {
  const wasRunning = new Set(before.filter((j) => j.status === "running").map((j) => j.id));
  return now.some((j) => wasRunning.has(j.id) && (j.status === "done" || j.status === "matched"));
}

/** A fade's steps: the levels (0–1) to pass through going from `from` to `to`, a step every `SOUND.stepMs`, ending exactly on `to`. */
export function fadeSteps(from: number, to: number, fadeMs: number): number[] {
  const count = Math.max(1, Math.round((fadeMs * Math.abs(to - from)) / SOUND.stepMs));
  return Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 1)) / count);
}
