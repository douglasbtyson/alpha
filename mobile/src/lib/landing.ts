/**
 * A scoop that has just finished, on its way to its place: its row in the section it lives in on
 * HQ, Posts or Products (the owner asked in December 2026 for a finished scoop to be animated
 * into its appropriate place and followed there, zooming out first when that's what it takes).
 *
 * On HQ, the in-progress block holds the scoop until its row has come, HQ changes to its section
 * and the scoop moves down onto its row (app/history.tsx); the list scrolls back to its top first,
 * and an open story closes. From a scoop's page, the view first pulls back and travels along the arm
 * to HQ (lib/travel.ts), and the same thing happens there: this keeps the scoop, as the block last
 * showed it, for HQ to pick up when the view gets there. No React Native imports, so it is unit-tested.
 */
import { justFinished, progressLine, type ProgressLine } from "./banner";
import type { ActiveJob } from "./types";

export const LANDING = {
  /** A finished scoop not picked up by HQ within this long is just in its list (ms). */
  stale: 12_000,
};

/** A scoop that has just finished: its job, its report (its row on HQ), and the in-progress block as it last showed it. */
export interface Landing {
  id: string;
  reportId: string;
  held: ProgressLine;
  at: number;
}

/**
 * The scoop that has just finished with a report of its own, between two lists of running scoops:
 * the one that was on the in-progress block and is now done (not one scooped before, which has no
 * new row, nor one that failed or was cancelled).
 */
export function finishedBetween(before: ActiveJob[], after: ActiveJob[], keptTitle: ((id: string) => string | null) | undefined, now: number): Landing | null {
  if (before === after) return null;
  const held = progressLine(before, keptTitle);
  const id = justFinished(held, after);
  if (!held || !id) return null;
  const job = after.find((j) => j.id === id);
  return { id, reportId: job?.result?.report_id ?? id, held, at: now };
}

/**
 * Where the finished scoop is followed from: "hq" (HQ is on screen and does it itself), "travel"
 * (a scoop's page: the view goes to HQ along the arm first), or "stay" (any other page, or Settings
 * open over it: nothing moves under you, and the scoop is simply in its list).
 */
export function followFrom(path: string, canTravel: boolean): "hq" | "travel" | "stay" {
  if (path === "/history") return "hq";
  if ((path === "/" || path.startsWith("/report/")) && canTravel) return "travel";
  return "stay";
}

let waiting: Landing | null = null;

/** Keeps a finished scoop for HQ to pick up when the view gets there. */
export function keepLanding(l: Landing | null): void {
  waiting = l;
}

/** The finished scoop on its way to HQ, if there is one and it's fresh. */
export function landingNow(now: number): Landing | null {
  return waiting && now - waiting.at <= LANDING.stale ? waiting : null;
}

/** HQ picks the finished scoop up: it's handed over once. */
export function takeLanding(now: number): Landing | null {
  const l = landingNow(now);
  waiting = null;
  return l;
}
