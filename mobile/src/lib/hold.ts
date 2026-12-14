/**
 * Refreshing HQ with a held swipe (the owner asked for this in December 2026): drag HQ's list past
 * its top (a swipe down) or past its bottom (a swipe up) and keep holding, and it looks again: new
 * stories for the Trending feed, and the list of scoops. A swipe that's let go at once only scrolls.
 * No React Native imports, so it is unit-tested.
 */
export const HOLD = {
  /** How far past its end the list has to be dragged (points; the iPhone's rubber band takes about three times that of finger travel). */
  pull: 56,
  /** How long it has to be held there (ms). */
  ms: 600,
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

/** What the note at that end of the list says. */
export function holdNote(state: "holding" | "refreshing", feed: boolean): string {
  if (state === "holding") return "Keep holding to refresh";
  return feed ? "Finding new stories…" : "Refreshing…";
}
