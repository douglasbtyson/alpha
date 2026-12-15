/**
 * A review popping out of its row on HQ, and going back into it (the owner asked for this in
 * mid-December 2026: review screens merge with their Posts or Products page the way a story on
 * HQ's feed does, popping out when selected and minimizing back to the list when done; and then,
 * a day later, for the animation to match the story's more closely). It takes the place of the
 * move along a level arm between HQ and the review (lib/travel.ts still hands the move from one
 * screen to the other: who plays it, the stand-ins, the review folded to its headline).
 *
 * Like a story's screen (lib/story.ts), with its timing and easing: the review's own glass screen,
 * the color of its row (blue for a post review, purple for a product review), grows out of the row
 * to where the review's screen sits at the top of the page, while the list behind pulls back a
 * little and dims; what the screen holds (the review's picture, title, verdict and score) fades in
 * over the last part of the growing, and the review then unfolds into its briefing, its 3D tree
 * under it as before. Going back runs it backward, faster, as a story closes: the review folds to
 * its headline, which fades as its screen shrinks back into its row and the list comes forward.
 * Flat moves and scales only. `p` runs from 0 (on HQ) to 1 (on the review), as in lib/travel.ts.
 * No React Native imports, so it is unit-tested.
 */
import { STORY, growFrom, type Rect } from "./story";
import { TRAVEL, type Box, type Trip } from "./travel";

export const POP = {
  /** Out of the row, and back into it (ms): a story's own timing. */
  openMs: STORY.openMs,
  closeMs: STORY.closeMs,
  /** How see-through and how small the list behind gets, as behind a story. */
  behind: STORY.behind,
  behindScale: STORY.behindScale,
  /** What the screen holds fades in over the last part of the growing (0-1), as a story's does. */
  fadeFrom: STORY.fadeFrom,
  /** The review's folded screen when its height hasn't been measured yet (points). */
  headH: 96,
  /** The review's screen hangs this far below the top of its page (Tree3D's PAD_TOP). */
  padTop: 14,
  /** How solid a popup review's glass is, so the list behind doesn't show through its words (a story's is 0.95). */
  solid: 0.95,
  /** The corners of the review's glass screen (points). */
  corner: 16,
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Fast out of the row and slowing into place, as a story's screen grows. */
export const popEase = (p: number) => 1 - (1 - clamp01(p)) ** 3;
/** How far through the last part of the growing `p` is (0 until `POP.fadeFrom`, 1 at the end). */
const last = (p: number) => smooth((p - POP.fadeFrom) / (1 - POP.fadeFrom));

/** The review's row on HQ, in the window: as wide as the list, around the point the move's `row` gives. */
export function rowRect(trip: Pick<Trip, "row" | "rowH">, width: number): Rect {
  const h = Math.max(1, trip.rowH ?? 38);
  return { x: TRAVEL.rowInset, y: trip.row.y - h / 2, w: Math.max(1, width - 2 * TRAVEL.rowInset), h };
}

/**
 * The review's glass screen, folded to its headline, in the window: where the growing ends.
 * `headH`: its height as last measured, when it has been seen before.
 */
export function headRect(scoop: Box, width: number, headH?: number | null): Rect {
  const h = Math.max(1, headH && headH > 0 ? headH : POP.headH);
  return { x: TRAVEL.edge, y: scoop.top + POP.padTop, w: Math.max(1, width - 2 * TRAVEL.edge), h };
}

/**
 * HQ's page at `p`: it pulls back a little and dims behind the growing screen, as behind a story,
 * and stays there, dimmed, behind the open review (the review's page draws it so: the owner asked
 * in December 2026 for review popups to match a story's, the list still showing behind).
 */
export function hqAt(p: number): { scale: number; opacity: number } {
  const e = popEase(p);
  return { scale: lerp(1, POP.behindScale, e), opacity: lerp(1, POP.behind, e) };
}

/** What the review's screen holds at `p`: in its place throughout, fading in over the last part of the growing. */
export function scoopAt(p: number): { opacity: number } {
  return { opacity: last(p) };
}

/**
 * The growing glass screen at `p`, laid out where the review's screen sits (`headRect`): a move and
 * two flat scales that make it the row at 0 and ease away to none at 1. It gives way to the
 * review's own screen, in the same place, right at the end.
 */
export function frameAt(p: number, from: Rect, to: Rect): { x: number; y: number; scaleX: number; scaleY: number; opacity: number } {
  const e = popEase(p);
  const g = growFrom(from, to);
  return { x: g.x * (1 - e), y: g.y * (1 - e), scaleX: lerp(g.scaleX, 1, e), scaleY: lerp(g.scaleY, 1, e), opacity: 1 - smooth((p - 0.88) / 0.12) };
}
