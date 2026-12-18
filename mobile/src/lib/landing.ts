/**
 * A review that has just finished, on its way to its place: its row in the section it lives in on
 * HQ, Posts or Products (the owner asked in December 2026 for a finished review to be animated
 * into its appropriate place and followed there, zooming out first when that's what it takes).
 *
 * On HQ, the in-progress block holds the review until its row has come, and the review moves down
 * onto its row in the section you're on, under Recent Reviews on HQ's own (app/history.tsx); the list scrolls back to its top first,
 * and an open story closes. From a review's page, the view first pulls back and travels along the arm
 * to HQ (lib/travel.ts), and the same thing happens there: this keeps the review, as the block last
 * showed it, for HQ to pick up when the view gets there. No React Native imports, so it is unit-tested.
 */
import { justFinished, progressLine, type ProgressLine } from "./banner";
import type { ActiveJob } from "./types";

export const LANDING = {
  /** A finished review not picked up by HQ within this long is just in its list (ms). */
  stale: 12_000,
};

/** A review that has just finished: its job, its report (its row on HQ), and the in-progress block as it last showed it. */
export interface Landing {
  id: string;
  reportId: string;
  held: ProgressLine;
  at: number;
}

/**
 * The review that has just finished with a report of its own, between two lists of running reviews:
 * the one that was on the in-progress block and is now done (not one reviewed before, which has no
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
 * What happens when a review finishes, by the page you're on: "hq" (HQ is on screen: the review moves
 * onto its row and then opens, and HQ does that itself), "notice" (a review's page: you're reading
 * another one, so a notice at the top of the page names the new one, and nothing moves under you;
 * lib/newReviews.ts), or "stay" (any other page, or Settings open over it: the review is simply in its list).
 */
export function followFrom(path: string): "hq" | "notice" | "stay" {
  if (path === "/history") return "hq";
  if (path === "/" || path.startsWith("/report/")) return "notice";
  return "stay";
}

let waiting: Landing | null = null;

/** Keeps a finished review for HQ to pick up when the view gets there. */
export function keepLanding(l: Landing | null): void {
  waiting = l;
}

/** The finished review on its way to HQ, if there is one and it's fresh. */
export function landingNow(now: number): Landing | null {
  return waiting && now - waiting.at <= LANDING.stale ? waiting : null;
}

/** HQ picks the finished review up: it's handed over once. */
export function takeLanding(now: number): Landing | null {
  const l = landingNow(now);
  waiting = null;
  return l;
}
