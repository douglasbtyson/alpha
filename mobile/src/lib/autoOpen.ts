/**
 * Showing a scoop in progress as soon as it starts, however it was started (Back Tap, the Share
 * sheet, the computer): on My HQ, whose top line shows scoops in progress (the owner asked for this
 * in December 2026, in place of a screen for each scoop in progress). No React Native imports, so it
 * is unit-tested.
 */
import type { ActiveJob } from "./types";

const startedAt = (j: ActiveJob) => Date.parse(j.started_at) || 0;

/**
 * Which scoop in progress to show now, from the server's list of running and recently finished scoops.
 *
 * `seen` is when the newest scoop already dealt with started, or undefined before the first list
 * arrives. Returns the newest scoop that has started since and is still running, if any, and the
 * `seen` to keep once it has been dealt with. On the first list (`first`), a scoop already running
 * is offered too: My HQ shows it, if the app has just opened on its main screen.
 */
export function auditToOpen(jobs: ActiveJob[], seen: number | undefined): { open: ActiveJob | null; seen: number; first: boolean } {
  const newest = Math.max(seen ?? 0, ...jobs.map(startedAt));
  const running = (list: ActiveJob[]) => list.filter((j) => j.status === "running").sort((a, b) => startedAt(b) - startedAt(a))[0] ?? null;
  if (seen === undefined) return { open: running(jobs), seen: newest, first: true };
  return { open: running(jobs.filter((j) => startedAt(j) > seen)), seen: newest, first: false };
}

/**
 * What to do about a scoop in progress, given the screen you're on (`path`, as Expo Router names it):
 * - "open": go to My HQ, where it shows in progress.
 * - "stay": you're on My HQ already.
 * - "wait": decide again once you leave this screen. The Back Tap and Share screens go to My HQ by
 *   themselves once they've sent their scoop, and Settings isn't closed under you while you type.
 * One already running when the app opens (`first`) takes you to My HQ only from the main screen, so
 * a scoop you opened from a notification stays on screen.
 */
export function jumpFor(path: string, first = false): "open" | "stay" | "wait" {
  if (path === "/scan" || path === "/share" || path === "/settings") return "wait";
  if (path === "/history") return "stay";
  if (first && path !== "/") return "stay";
  return "open";
}
