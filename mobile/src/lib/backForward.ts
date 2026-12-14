/**
 * Where you've been in the app, for the yellow back and forward arrows at the bottom of the screen.
 * A place is a screen and what it shows (a review's screen and which review). Going back with the
 * arrow keeps the places after it, so the forward arrow can return to them; going anywhere new, or
 * back any other way (a swipe, the title bar's Back), forgets them. No React Native imports, so it
 * is unit-tested.
 */

export interface Place {
  /** The screen's route name, e.g. "index" or "report/[id]". */
  name: string;
  /** What it shows, e.g. { id: "abc123" }. */
  params: Record<string, string>;
}

export interface Visits {
  places: Place[];
  /** Which of `places` is on screen now (-1 before the first). */
  at: number;
}

/** Which arrow was just tapped, if one was. */
export type Move = "back" | "forward" | null;

/** Screens the arrows leave out: Settings (a sheet you swipe away), the short "Getting the review" screens that hand over to the review, and a connect link's screen, which is done with once it has connected. */
export const SKIPPED = new Set(["settings", "scan", "share", "connect"]);

/** How many places are remembered. */
const MAX = 50;

export const NO_VISITS: Visits = { places: [], at: -1 };

/** The same screen showing the same thing (how you got there doesn't matter). */
export function samePlace(a: Place, b: Place): boolean {
  return a.name === b.name && (a.params.id ?? "") === (b.params.id ?? "");
}

const replaceAt = (places: Place[], i: number, place: Place) => places.map((p, k) => (k === i ? place : p));

/** Notes that the app now shows `place`; `move` is the arrow just tapped, if any. */
export function arrive(v: Visits, place: Place, move: Move): Visits {
  if (SKIPPED.has(place.name)) return v;
  const { places, at } = v;
  const here = places[at];
  if (here && samePlace(here, place)) return { places: replaceAt(places, at, place), at };
  const prev = places[at - 1];
  if (prev && samePlace(prev, place)) {
    // Back with the arrow keeps where you were, for the forward arrow; any other way back doesn't.
    const kept = move === "back" ? places : places.slice(0, at);
    return { places: replaceAt(kept, at - 1, place), at: at - 1 };
  }
  const next = places[at + 1];
  if (next && move === "forward" && samePlace(next, place)) return { places: replaceAt(places, at + 1, place), at: at + 1 };
  const all = [...places.slice(0, at + 1), place];
  const drop = Math.max(0, all.length - MAX);
  return { places: all.slice(drop), at: all.length - 1 - drop };
}

/** Where the back arrow goes, or null when there's nowhere to go back to. */
export function backTo(v: Visits): Place | null {
  return v.at > 0 ? (v.places[v.at - 1] ?? null) : null;
}

/** Where the forward arrow goes: only after going back with the back arrow. */
export function forwardTo(v: Visits): Place | null {
  return v.at >= 0 && v.at < v.places.length - 1 ? (v.places[v.at + 1] ?? null) : null;
}

/**
 * How many screens to close to reach `place` when it is still open underneath the screen at `top`
 * (it keeps everything as you left it, like an open Ask AI chat), or 0 when it isn't and has
 * to be opened again.
 */
export function closeCount(stack: Place[], top: number, place: Place): number {
  for (let i = top - 1; i >= 0; i--) if (stack[i] && samePlace(stack[i]!, place)) return top - i;
  return 0;
}

/** The address of a screen, for opening it again: "index" → "/", "report/[id]" → "/report/[id]". */
export function pathOf(name: string): string {
  return name === "index" ? "/" : `/${name}`;
}

/**
 * A route's params as plain text (the only kind a place keeps), without `via`, which only says how
 * it was opened (along the arm from HQ or a review, with no slide of its own: lib/travel.ts).
 */
export function placeParams(params: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (params && typeof params === "object") for (const [k, v] of Object.entries(params)) if (typeof v === "string" && k !== "via") out[k] = v;
  return out;
}

let open: { places: Place[]; top: number } | null = null;

/** The app's stack of open screens, bottom first, as the arrows last saw it. */
export function setOpenStack(stack: { places: Place[]; top: number } | null): void {
  open = stack;
}

/** The app's stack of open screens, bottom first, and which one is on top (null before it's known). */
export function openStack(): { places: Place[]; top: number } | null {
  return open;
}

/** The screen just under the one on top, if there is one. */
export function placeBelow(stack: { places: Place[]; top: number } | null): Place | null {
  return stack && stack.top > 0 ? (stack.places[stack.top - 1] ?? null) : null;
}
