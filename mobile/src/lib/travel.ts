/**
 * Moving between My HQ and a scoop, in 3D (the owner asked for this in December 2026). My HQ lives
 * on the far left, the scoops to its right, each joined to My HQ by a 3D pipe: an arm that runs out
 * of its row's right end, across into the gap between them, up or down, and across into the left
 * side of the scoop's screen. Tapping a scoop on My HQ moves the view right along that arm: My HQ's
 * list slides away to the left as the arm comes into view, lit from the row with a light running
 * ahead of it, and the scoop's screen slides in from the right at its end. Going back to My HQ runs
 * the same move backward.
 *
 * My HQ and the scoop are separate screens, so the move is made in two halves: My HQ plays the first
 * part, then the scoop's screen opens without an animation of its own and plays the rest (the other
 * way round going back). Each half draws the arm where the other left it, so it reads as one move.
 * No React Native imports, so it is unit-tested.
 */
import { shiftPath, sidePath, type Point } from "./tree3d";

export const TRAVEL = {
  /** The gap between My HQ and the scoops, in screen widths: the arm turns up or down in the middle of it. */
  gap: 0.5,
  /** My HQ's part of the move (ms). */
  outMs: 300,
  /** The scoop's part of the move (ms): about the same speed where they meet. */
  inMs: 370,
  /** How far through the whole move (0–1) the screens change over. */
  swap: 0.45,
  /**
   * On My HQ, before the scoop's screen has been seen: how far below the top of the page its arm
   * meets it (the middle of its title).
   */
  attach: 54,
  /** The scoop's screen's left side is this far from the phone's left edge (Tree3D's FLAT_X). */
  edge: 14,
  /** A row's right end is this far from the phone's right edge (My HQ's list padding). */
  rowInset: 12,
  /** The middle of My HQ's first row, below the top of its page: where the arm goes for a scoop whose row isn't known. */
  firstRow: 166,
  /** Rows nearer than this to the top or bottom of the page have their arm drawn this far in, so it stays on screen. */
  margin: 40,
  /** A move set off longer ago than this is forgotten (ms). */
  stale: 5000,
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 2);
const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** How far apart My HQ and a scoop's screen are, left edge to left edge (points). */
export function span(width: number): number {
  return width * (1 + TRAVEL.gap);
}

/**
 * How far right the view has moved at `p` through the move (0: on My HQ, 1: on the scoop), in
 * points: easing in as it leaves and out as it arrives.
 */
export function cameraAt(p: number, width: number): number {
  return easeInOut(clamp01(p)) * span(width);
}

/** How far right of its place the scoop's page is drawn at `p` (0 once it has arrived). */
export function scoopShift(p: number, width: number): number {
  return span(width) - cameraAt(p, width);
}

/** How far left of its place My HQ's page is drawn at `p` (0 on My HQ). */
export function hqShift(p: number, width: number): number {
  return -cameraAt(p, width);
}

/** My HQ fades as it slides away, gone by the time the screens change over. */
export function hqOpacity(p: number): number {
  return 1 - smooth((p - 0.1) / (TRAVEL.swap - 0.1));
}

/** The scoop's screen fades in once the screens have changed over. */
export function scoopOpacity(p: number): number {
  return smooth((p - TRAVEL.swap) / 0.25);
}

/** The arm: it comes into view as the move starts and is there all the way to the scoop, where a short piece of it stays. */
export function armOpacity(p: number): number {
  return smooth(p / 0.06);
}

/**
 * How much of the arm is lit (0–1 of its length), from the end the move starts at: a light runs
 * ahead of the view, from the row to the scoop (or back).
 */
export function armReach(p: number, to: "scoop" | "hq"): number {
  const along = to === "scoop" ? p : 1 - p;
  return easeOut(clamp01(along / 0.85));
}

/** The light along the arm fades as the move ends. */
export function litOpacity(p: number, to: "scoop" | "hq"): number {
  const along = to === "scoop" ? p : 1 - p;
  return 1 - smooth((along - 0.86) / 0.14);
}

/**
 * The arm, in the scoop's page's own points: out of the row's right end (`row`, in My HQ's page's
 * points), across into the middle of the gap, up or down, and across into the left side of the
 * scoop's screen at `attach`.
 */
export function armRoute(row: Point, attach: Point, width: number): Point[] {
  const from = { x: row.x - span(width), y: row.y };
  return sidePath(from, attach, -(TRAVEL.gap * width) / 2);
}

/** The same arm in My HQ's page's points. */
export function hqRoute(route: Point[], width: number): Point[] {
  return shiftPath(route, span(width));
}

/** Where a row's arm leaves it on a page `height` points tall: its right end, kept on screen. */
export function rowEnd(y: number, width: number, height: number): Point {
  const lo = TRAVEL.margin;
  const hi = Math.max(lo, height - TRAVEL.margin);
  return { x: width - TRAVEL.rowInset, y: Math.max(lo, Math.min(hi, y)) };
}

/**
 * Coming back to My HQ, where the arm meets the list at `p`: where the scoop's screen aimed it
 * (`aimed`, at the changeover) eased onto the row as it really is on the page (`row`, at 0). The scoop
 * aims at the row it was opened from, or at a guess when it wasn't opened from My HQ.
 */
export function landing(aimed: Point, row: Point, p: number): Point {
  const k = smooth(p / TRAVEL.swap);
  return { x: row.x + (aimed.x - row.x) * k, y: row.y + (aimed.y - row.y) * k };
}

/** A move between My HQ and a scoop, set off by one screen for the next one to finish. */
export interface Trip {
  /** Where it's going. */
  to: "scoop" | "hq";
  /** The scoop opened (to a scoop) or left (to My HQ); null: whichever scoop the main screen shows. */
  id: string | null;
  /** The row's right end, in the window's points. */
  row: Point;
  /** How far down the window the arm meets the scoop's screen. */
  attachY: number;
  /** How far down the window the page it left starts: both pages sit under the same title bar, so the
   *  page it arrives at starts there too, which places the arm before that page has been measured. */
  top: number;
  /** When it set off (ms). */
  at: number;
}

let pending: Trip | null = null;
/** Where each scoop's row was on My HQ when it was last opened from there (window points). */
const rows = new Map<string, Point>();

const listeners = new Set<(trip: Trip) => void>();

/** Sets off a move; the screen it goes to finishes it. */
export function setOff(trip: Trip): void {
  pending = trip;
  if (trip.to === "scoop" && trip.id) rows.set(trip.id, trip.row);
  for (const l of listeners) l(trip);
}

/** Hears every move set off (My HQ gets ready for one coming back to it). Returns a function that stops listening. */
export function onSetOff(listener: (trip: Trip) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The move coming to this screen, if there is one: to My HQ, or to the scoop `id` (or any scoop, when the move names none). */
export function tripFor(to: "scoop" | "hq", id: string | null, now = Date.now()): Trip | null {
  const t = pending;
  if (!t || t.to !== to || now - t.at > TRAVEL.stale) return null;
  if (to === "scoop" && t.id && id && t.id !== id) return null;
  return t;
}

/** The move has been finished (or dropped): it won't be played again. */
export function arrived(trip: Trip | null): void {
  if (trip && pending === trip) pending = null;
}

/** Where a scoop's row was on My HQ when it was last opened from there. */
export function rowFor(id: string | null): Point | null {
  return id ? (rows.get(id) ?? null) : null;
}

/** Plays a screen's half of a move away from it, and sets off the move for the next screen. */
export type Leave = (to: { id: string | null }) => Promise<Trip | null>;

const leavers: { hq: { key: string; leave: Leave } | null; scoop: { key: string; leave: Leave } | null } = { hq: null, scoop: null };

/**
 * The screen on top says how it leaves (My HQ, or a scoop's screen); returns a function that stops
 * it, when that screen is no longer on top.
 */
export function canLeave(side: "hq" | "scoop", key: string, leave: Leave): () => void {
  leavers[side] = { key, leave };
  return () => {
    if (leavers[side]?.key === key) leavers[side] = null;
  };
}

/** How the screen on top leaves, if it's My HQ (`hq`) or a scoop's screen (`scoop`) and can. */
export function leaverOf(side: "hq" | "scoop"): Leave | null {
  return leavers[side]?.leave ?? null;
}

/** Whether a route is a scoop's screen (the main screen shows one too). */
export function isScoopScreen(name: string): boolean {
  return name === "index" || name === "report/[id]";
}
