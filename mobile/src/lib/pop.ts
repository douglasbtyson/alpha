/**
 * A review popping out of its row on HQ, and going back into it (the owner asked for this in
 * mid-December 2026: review screens merge with their Posts or Products page the way a story on
 * HQ's feed does, popping out when selected and minimizing back to the list when done). It takes
 * the place of the move along a level arm between HQ and the review (lib/travel.ts still hands the
 * move from one screen to the other: who plays it, the stand-ins, the review folded to its headline).
 *
 * Tapping a row: a glass screen in the row's color grows out of the row over the page while the
 * list behind pulls back a little and fades; the review's headline lifts out of the row, growing,
 * and rises to its place at the top of the page, where the review then unfolds into its briefing,
 * with its 3D tree under it as before. Going back runs it backward: the review folds to its
 * headline, which sinks back into its row as the list comes forward again. Flat moves and scales
 * only. `p` runs from 0 (on HQ) to 1 (on the review), as in lib/travel.ts. No React Native
 * imports, so it is unit-tested.
 */
import { growFrom, type Rect } from "./story";
import { TRAVEL, ease, type Box, type Trip } from "./travel";

export const POP = {
  /** The whole pop, out of the row or back into it (ms). */
  ms: 460,
  /** How small the list behind gets as the review comes out. */
  behindScale: 0.94,
  /** How small the review's headline is as it leaves its row. */
  small: 0.82,
  /** The headline is fully there this far through (0-1); the row has become it. */
  shownBy: 0.35,
  /** Room around the glass screen when it has grown over the page (points). */
  inset: 6,
  /** The corners of the glass screen (points, at full size). */
  corner: 22,
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The review's row on HQ, in the window: as wide as the list, around the point the move's `row` gives. */
export function rowRect(trip: Pick<Trip, "row" | "rowH">, width: number): Rect {
  const h = Math.max(1, trip.rowH ?? 38);
  return { x: TRAVEL.rowInset, y: trip.row.y - h / 2, w: Math.max(1, width - 2 * TRAVEL.rowInset), h };
}

/** The glass screen grown over the review's page, in the window. */
export function pageRect(scoop: Box, width: number): Rect {
  return { x: POP.inset, y: scoop.top + POP.inset / 2, w: Math.max(1, width - 2 * POP.inset), h: Math.max(1, scoop.h - POP.inset) };
}

/** HQ's page at `p`: it pulls back a little and fades as the review comes out, and is gone once the review is there. */
export function hqAt(p: number): { scale: number; opacity: number } {
  return { scale: lerp(1, POP.behindScale, ease(p)), opacity: 1 - smooth(p) };
}

/**
 * The review's page at `p`, as a move down and a scale about the middle of its page (`scoop`, as
 * tall as `scoop.h`): its headline, whose middle is `TRAVEL.attach` below the top of its page at
 * rest, sits on the row at 0, small and unseen, and is in its own place, whole, at 1.
 */
export function scoopAt(p: number, trip: Pick<Trip, "row" | "scoop">): { y: number; scale: number; opacity: number } {
  const e = ease(p);
  const scale = lerp(POP.small, 1, e);
  const half = trip.scoop.h / 2;
  // Where the middle of the headline is in the window now, and where the scale alone would put it.
  const want = lerp(trip.row.y, trip.scoop.top + TRAVEL.attach, e);
  const scaled = trip.scoop.top + half + scale * (TRAVEL.attach - half);
  return { y: want - scaled, scale, opacity: smooth(p / POP.shownBy) };
}

/**
 * The glass screen at `p`, laid out over the page (`pageRect`): a move and two flat scales that
 * make it the row at 0 and ease away to none at 1; it shows on the way and has faded by either end.
 */
export function frameAt(p: number, from: Rect, to: Rect): { x: number; y: number; scaleX: number; scaleY: number; opacity: number } {
  const e = ease(p);
  const g = growFrom(from, to);
  return { x: g.x * (1 - e), y: g.y * (1 - e), scaleX: lerp(g.scaleX, 1, e), scaleY: lerp(g.scaleY, 1, e), opacity: Math.sin(Math.PI * clamp01(p)) ** 0.6 };
}
