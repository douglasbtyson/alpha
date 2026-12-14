/**
 * Dragging a list past its end. On HQ's Trending feed, scrolling past the bottom adds more stories
 * to the feed, with the circling spheres fading in under it meanwhile; scrolling past the top does
 * nothing (the owner asked for both in December 2026, in place of a held swipe at either end that
 * looked for new stories, with its "Keep holding to refresh" note). On a review's page, pulling well
 * past either end goes to HQ. No React Native imports, so it is unit-tested.
 */
export const HOLD = {
  /** How far past its end the list has to be dragged (points; the iPhone's rubber band takes about three times that of finger travel). */
  pull: 56,
};

/**
 * Which end of the list is dragged far enough past to count, if either: the list is scrolled `y`
 * points, its content is `content` points tall, and `view` points of it show.
 */
export function heldEnd(y: number, content: number, view: number, pull: number = HOLD.pull): "top" | "bottom" | null {
  if (y <= -pull) return "top";
  const end = Math.max(0, content - view);
  if (view > 0 && y >= end + pull) return "bottom";
  return null;
}
