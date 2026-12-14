/**
 * troonooz's sounds (the owner asked for them in December 2026): a low, ethereal, starship-like hum
 * in the background while the app is open; a soft pulsing while a review is in progress, with a boop
 * when it's done; and a soft circuit zap when a screen is tapped. What should be playing, worked out
 * here with no React Native imports, so it is unit-tested; lib/sound.ts plays it.
 */
import type { ActiveJob } from "./types";

/** How loud each sound plays (0–1 of the iPhone's volume), all kept low, and how long the two that loop take to fade in and out (ms). */
export const SOUND = {
  hum: 0.28,
  pulse: 0.3,
  boop: 0.5,
  zap: 0.28,
  humFadeMs: 1500,
  pulseFadeMs: 500,
  /** How often a fade steps (ms). */
  stepMs: 60,
} as const;

export type Loop = "hum" | "pulse";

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
