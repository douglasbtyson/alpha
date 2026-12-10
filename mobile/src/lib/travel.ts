/**
 * Moving between My HQ and a scoop, in 3D (the owner asked for this in December 2026, and then for
 * both screens to stay fully in view the whole way, joined by an arm that runs only straight
 * across). My HQ lives on the left, each scoop to its right, joined to My HQ by a 3D pipe: an arm
 * that runs level, straight across, from the right end of the scoop's row into the left side of the
 * scoop's screen, at its title. The row and the title are at different heights on their own
 * screens, so the scoop's screen sits higher or lower than My HQ (as far as it takes for the arm to
 * run level), and the view travels to it on a slant.
 *
 * Tapping a scoop on My HQ sets the view off along the arm: it pulls back until My HQ and the
 * scoop's screen are both in view, whole, side by side with the lit arm between them, moving across
 * and down (or up) as it goes, then closes in on the scoop's screen until it fills the phone. Going
 * back to My HQ runs the same move backward. Neither screen fades: both are drawn whole the whole way,
 * each inside a glass frame that shows while the view is pulled back.
 *
 * My HQ and the scoop are separate screens, so the move is made in two halves. The screen it starts
 * on plays the first half, drawing the other screen as it looks (a stand-in) where it sits in the
 * world; at the middle of the move, where both are small and in view, the other screen opens with
 * no animation of its own and plays the rest, drawing the first one's stand-in. No React Native
 * imports, so it is unit-tested.
 */
import type { Point } from "./tree3d";
import type { RecordSummary } from "./types";

export const TRAVEL = {
  /** The gap between My HQ and the scoops, in screen widths: the arm crosses it. */
  gap: 0.25,
  /** Each screen's half of the move (ms): My HQ's, then the scoop's (or the other way round). */
  halfMs: 420,
  /** Where the screens change over (0–1 through the move): the middle, where both are in view. */
  swap: 0.5,
  /** Room left around the two screens when the view has pulled back to show them both (points). */
  room: 10,
  /** The furthest the view pulls back: the screens never get smaller than this. */
  minScale: 0.3,
  /** The corners of a screen's glass frame while the view is pulled back (points, at full size). */
  corner: 26,
  /** A scoop's screen's left side is this far from the phone's left edge (Tree3D's FLAT_X). */
  edge: 14,
  /** Before a scoop's screen has been seen: how far below the top of its page its arm meets it (the middle of its title). */
  attach: 54,
  /** A row's right end is this far from the phone's right edge (My HQ's list padding). */
  rowInset: 12,
  /** The middle of My HQ's first row, below the top of its page: where the arm goes for a scoop whose row isn't known. */
  firstRow: 166,
  /** Rows (and a scoop's title) nearer than this to the top or bottom of the page have the arm drawn this far in, so it stays on screen. */
  margin: 40,
  /** A move set off longer ago than this is forgotten (ms). */
  stale: 5000,
};

/** A page (the part of a screen under its title bar) in the window: it is as wide as the phone. */
export interface Box {
  top: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clamp01 = (t: number) => clamp(t, 0, 1);
/** Eases in and out: slow away, fast in the middle, slow to a stop. */
export const ease = (t: number) => {
  const k = clamp01(t);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2;
};
const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** How far apart My HQ and a scoop's screen are, left edge to left edge (points). */
export function span(width: number): number {
  return width * (1 + TRAVEL.gap);
}

/** A move between My HQ and a scoop, set off by one screen for the next one to finish. All in the window's points. */
export interface Trip {
  /** Where it's going. */
  to: "scoop" | "hq";
  /** The scoop opened (going to it) or left (going to My HQ); null: whichever scoop the main screen shows. */
  id: string | null;
  /** Where the arm leaves My HQ: the right end of the scoop's row, with My HQ as it is (or will be) at rest. */
  row: Point;
  /** Where the arm meets the scoop's screen, with its page as it is at rest: its left side, at the middle of its title. */
  attach: Point;
  /** My HQ's page and the scoop's page. */
  hq: Box;
  scoop: Box;
  /** How far each page's list is scrolled, as it is (or will be) at rest. */
  hqScroll: number;
  scoopScroll: number;
  /**
   * Coming back to My HQ: the row as it really is there, once found. The arm, still level, slides
   * onto it from `row` (where the scoop's screen aimed) on My HQ's half of the move.
   */
  land?: Point;
  /** When it set off (ms). */
  at: number;
}

/**
 * Where everything is in the world for a move: My HQ's page where it is at rest in the window, the
 * scoop's page `off` to the right and down (up when negative) from where it is at rest, so the arm
 * runs level; and the view, from My HQ to the middle of the move (`half` across and down, the
 * screens `small`) to the scoop.
 */
export interface Course {
  width: number;
  /** Where the scoop's page sits, from its place at rest: one screen and the gap to the right, and down by how far the row is below its title. */
  off: Point;
  /** The middle of the view, which the view pulls back toward. */
  mid: Point;
  /** How far the view has moved at the middle of the move, and how small the screens are there. */
  half: Point;
  small: number;
  /** The arm, level: from My HQ's row (`x0`) to the scoop's screen (`x1`), at `y`, in the world. */
  arm: { x0: number; x1: number; y: number };
}

export function courseOf(trip: Trip, width: number): Course {
  const across = span(width);
  const down = trip.row.y - trip.attach.y;
  // The part of the window both pages show in: the view pulls back about its middle.
  const vTop = Math.max(trip.hq.top, trip.scoop.top);
  const vBottom = Math.max(vTop + 1, Math.min(trip.hq.top + trip.hq.h, trip.scoop.top + trip.scoop.h));
  const mid = { x: width / 2, y: (vTop + vBottom) / 2 };
  // Both pages as they sit in the world, and the room they take together.
  const top = Math.min(trip.hq.top, trip.scoop.top + down);
  const bottom = Math.max(trip.hq.top + trip.hq.h, trip.scoop.top + trip.scoop.h + down);
  const wide = across + width;
  const tall = Math.max(1, bottom - top);
  const room = 2 * TRAVEL.room;
  const small = clamp(Math.min((width - room) / wide, (vBottom - vTop - room) / tall), TRAVEL.minScale, 1);
  return {
    width,
    off: { x: across, y: down },
    mid,
    half: { x: wide / 2 - width / 2, y: (top + bottom) / 2 - mid.y },
    small,
    arm: { x0: trip.row.x, x1: across + trip.attach.x, y: trip.row.y },
  };
}

/**
 * Where the view is at `p` through the move (0: on My HQ, 1: on the scoop): how far it has moved
 * across and down from My HQ (`pan`), and how big the screens are (`scale`). Each half eases in and
 * out on its own: from one screen, pulling back and moving to where both are in view, and from there
 * closing in on the other, so a pause at the changeover (while a scoop loads) never looks like a stop.
 */
export function cameraAt(p: number, k: Course): { pan: Point; scale: number } {
  const t = clamp01(p);
  if (t <= TRAVEL.swap) {
    const e = ease(t / TRAVEL.swap);
    return { pan: { x: k.half.x * e, y: k.half.y * e }, scale: Math.pow(k.small, e) };
  }
  const e = ease((t - TRAVEL.swap) / (1 - TRAVEL.swap));
  return {
    pan: { x: k.half.x + (k.off.x - k.half.x) * e, y: k.half.y + (k.off.y - k.half.y) * e },
    scale: Math.pow(k.small, 1 - e),
  };
}

/** How far the view has pulled back at `p` (0: at rest, on a screen; 1: at the middle, both screens in view). */
export function zoomAt(p: number, k: Course): number {
  if (k.small >= 0.999) return 0;
  return clamp01(Math.log(cameraAt(p, k).scale) / Math.log(k.small));
}

/**
 * How to draw a screen's page (and whatever it holds of the world) at `p`, as React Native's
 * transform about the middle of the page (translate, then scale): `box` is the page in the window,
 * and `at` where the page's own things sit in the world, from where they are at rest (My HQ: none;
 * the scoop's page: `off`). At rest on its own screen, it's no move at all.
 */
export function layerAt(p: number, k: Course, box: Box, at: Point): { x: number; y: number; scale: number } {
  const { pan, scale } = cameraAt(p, k);
  const o = { x: k.width / 2, y: box.top + box.h / 2 };
  return {
    x: (k.mid.x - o.x) * (1 - scale) + scale * (at.x - pan.x),
    y: (k.mid.y - o.y) * (1 - scale) + scale * (at.y - pan.y),
    scale,
  };
}

/** Where a point of the world is on screen at `p` (window points). */
export function seenAt(p: number, k: Course, world: Point): Point {
  const { pan, scale } = cameraAt(p, k);
  return { x: (world.x - k.mid.x - pan.x) * scale + k.mid.x, y: (world.y - k.mid.y - pan.y) * scale + k.mid.y };
}

/**
 * Coming back to My HQ, how far the arm and the scoop's page have slid down (up when negative) at
 * `p`, onto the row as it really is (`land`) from where the scoop's screen aimed (`row`): all of the
 * way by the time My HQ is at rest, none of it at the changeover.
 */
export function landingAt(p: number, trip: Trip): number {
  if (!trip.land) return 0;
  return (trip.land.y - trip.row.y) * (1 - smooth(p / TRAVEL.swap));
}

/**
 * How far My HQ's stars, drifted as its list scrolled, have glided back to where a scoop's sky has
 * them (0: as drifted, on My HQ at rest; 1: by the changeover), so the sky doesn't jump when the
 * screens change over.
 */
export function skyAt(p: number): number {
  return smooth(p / TRAVEL.swap);
}

/** How far along a move toward `to` is at `p` (0 where it starts, 1 where it ends). */
const along = (p: number, to: "scoop" | "hq") => clamp01(to === "scoop" ? p : 1 - p);

/**
 * How much of the arm is lit (0–1 of its length), from the end the move starts at: a light runs
 * along it ahead of the view, from the row to the scoop (or back), and gets there just before the
 * screens change over, where both are in view.
 */
export function armReach(p: number, to: "scoop" | "hq"): number {
  return smooth((along(p, to) - 0.05) / 0.42);
}

/** The light along the arm fades as the move ends, back to metal like the rest of the pipes. */
export function litOpacity(p: number, to: "scoop" | "hq"): number {
  return 1 - smooth((along(p, to) - 0.84) / 0.16);
}

/** The arm comes out of the row as the move leaves My HQ, and goes back into it as it arrives there. */
export function armOpacity(p: number): number {
  return smooth(clamp01(p) / 0.08);
}

/** The light running at the tip of the lit part of the arm. */
export function sparkOpacity(p: number, to: "scoop" | "hq"): number {
  const r = armReach(p, to);
  return r > 0 && r < 1 ? Math.sin(Math.PI * r) * litOpacity(p, to) : 0;
}

/**
 * How lit the collar at one end of the arm is: the end the move starts from lights as it sets off,
 * the far end once the light gets there.
 */
export function collarLit(p: number, to: "scoop" | "hq", end: "scoop" | "hq"): number {
  const lit = litOpacity(p, to);
  if (end !== to) return lit * smooth(armReach(p, to) / 0.05);
  return lit * smooth((armReach(p, to) - 0.94) / 0.06);
}

/**
 * A curve sampled for React Native's animations, which run it on the phone's own animation thread
 * (straight lines between the samples): `n` steps across 0–1, with the middle (the changeover) among them.
 */
export function sampled(f: (p: number) => number, n = 64): { inputRange: number[]; outputRange: number[] } {
  const steps = Math.max(2, Math.round(n / 2) * 2);
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return { inputRange, outputRange: inputRange.map((p) => f(p)) };
}

/** Where a row's arm leaves it on a page `height` points tall: its right end, kept on screen. */
export function rowEnd(y: number, width: number, height: number): Point {
  const lo = TRAVEL.margin;
  const hi = Math.max(lo, height - TRAVEL.margin);
  return { x: width - TRAVEL.rowInset, y: clamp(y, lo, hi) };
}

/**
 * Where the arm meets a scoop's screen, in the window: its left side, `local` points below the top
 * of its page when it isn't scrolled (the middle of its title), with the page in `box` scrolled
 * `scroll` points; kept on screen when the title has scrolled away.
 */
export function attachPoint(box: Box, local: number, scroll: number): Point {
  const y = box.top + local - scroll;
  return { x: TRAVEL.edge, y: clamp(y, box.top + TRAVEL.margin, Math.max(box.top + TRAVEL.margin, box.top + box.h - TRAVEL.margin)) };
}

// ---- How My HQ looks, for its stand-in on a scoop's screen ----

/**
 * My HQ as it was last seen, so a scoop's screen can draw it, whole, during the move: its list, how
 * far it was scrolled, where it was in the window, and how its list is laid out (the room above its
 * header, the header's height, each row's height, the room between rows, all measured).
 */
export interface HqLook {
  /** Every scoop on the server's list (for a My HQ that opens fresh). */
  reports: RecordSummary[] | null;
  /** The scoops listed, after the filters and the search. */
  rows: RecordSummary[];
  scroll: number;
  box: Box | null;
  padTop: number;
  /** The header (Upload Scoop, the filters, the search box) and the room under it. */
  headerH: number;
  rowH: number;
  gap: number;
  /** How much lower the rows really were than the layout puts them (measured when it was left). */
  shift: number;
  error: string | null;
  /** My HQ is open (on top or underneath): only it says how it looks. */
  open: boolean;
}

let hqSeen: HqLook = { reports: null, rows: [], scroll: 0, box: null, padTop: 10, headerH: 138, rowH: 38, gap: 9.6, shift: 0, error: null, open: false };

/** My HQ as it was last seen. */
export function hqLook(): HqLook {
  return hqSeen;
}

/** Notes how My HQ looks now. */
export function keepHqLook(patch: Partial<HqLook>): void {
  hqSeen = { ...hqSeen, ...patch };
}

/** The top of row `i` of My HQ's list, below the top of the list's content (with its measured shift, unless `raw`). */
export function rowTop(look: HqLook, i: number, raw = false): number {
  return look.padTop + look.headerH + look.gap + i * (look.rowH + look.gap) + (raw ? 0 : look.shift);
}

/** The rows of My HQ in view on a page `h` points tall when its list is scrolled `scroll` points, each with its top below the top of the page. */
export function rowsInView(look: HqLook, scroll: number, h: number): { row: RecordSummary; top: number }[] {
  const out: { row: RecordSummary; top: number }[] = [];
  look.rows.forEach((row, i) => {
    const top = rowTop(look, i) - scroll;
    if (top + look.rowH > 0 && top < h) out.push({ row, top });
  });
  return out;
}

/**
 * Where the arm leaves My HQ for scoop `id`: its row's right end in the window (kept on screen), with
 * the list scrolled `scroll` points and the page in `box`; null when it isn't listed.
 */
export function rowPoint(look: HqLook, id: string | null, scroll: number, width: number, box: Box): Point | null {
  const i = id ? look.rows.findIndex((r) => r.id === id) : -1;
  if (i < 0) return null;
  const end = rowEnd(rowTop(look, i) - scroll + look.rowH / 2, width, box.h);
  return { x: end.x, y: end.y + box.top };
}

/** A scoop's summary as My HQ lists it, if it does. */
export function summaryOf(id: string | null): RecordSummary | null {
  if (!id) return null;
  return hqSeen.rows.find((r) => r.id === id) ?? hqSeen.reports?.find((r) => r.id === id) ?? null;
}

// ---- How each scoop's screen looks, for the move to it from My HQ ----

/** A scoop's screen as it was last seen: which scoop, how far it was scrolled, where its title is, and where its page is. */
export interface ScoopLook {
  id: string;
  scroll: number;
  /** The middle of its title, below the top of its page when it isn't scrolled (where the arm meets it). */
  attach: number;
  box: Box | null;
}

const scoopsSeen = new Map<string, ScoopLook>();
const attaches = new Map<string, number>();

/** Notes how a scoop's screen looks: by its id, or "main" for the main screen (which shows the running or most recent scoop). */
export function keepScoopLook(key: string, look: ScoopLook): void {
  scoopsSeen.set(key, look);
  attaches.set(look.id, look.attach);
}

export function scoopLook(key: string): ScoopLook | null {
  return scoopsSeen.get(key) ?? null;
}

/** Notes where a scoop's arm meets its screen (the middle of its title, below the top of its page). */
export function rememberAttach(id: string, local: number): void {
  attaches.set(id, local);
}

/** Where a scoop's arm meets its screen, below the top of its page, once its screen has been seen. */
export function attachFor(id: string | null): number | null {
  return id ? (attaches.get(id) ?? null) : null;
}

// ---- Handing a move from one screen to the next ----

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

/** Hears every move set off (the screen it goes to gets ready for it). Returns a function that stops listening. */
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

/**
 * Whether a move goes to this scoop's screen: one that names no scoop goes to the main screen, one
 * that names a scoop to that scoop's own screen.
 */
export function tripGoesTo(trip: Trip | null, id: string | null, main: boolean, now = Date.now()): boolean {
  if (!trip || trip.to !== "scoop" || now - trip.at > TRAVEL.stale) return false;
  return trip.id === null ? main : !main && trip.id === id;
}

/** The move set off and not yet finished, if there is one. */
export function pendingTrip(now = Date.now()): Trip | null {
  return pending && now - pending.at <= TRAVEL.stale ? pending : null;
}

/** The move has been finished (or dropped): it won't be played again. */
export function arrived(trip: Trip | null): void {
  if (trip && pending === trip) pending = null;
}

/** Where a scoop's row was on My HQ when it was last opened from there. */
export function rowFor(id: string | null): Point | null {
  return id ? (rows.get(id) ?? null) : null;
}

/**
 * Plays a screen's half of a move away from it, and sets off the move for the next screen. `fresh`:
 * the screen it goes to opens new (scrolled to the top), rather than being returned to as it was left.
 */
export type Leave = (to: { id: string | null; fresh?: boolean }) => Promise<Trip | null>;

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
