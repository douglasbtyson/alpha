/**
 * Since mid-December 2026 a review pops out of its row on HQ and minimizes back into it (the owner
 * asked for this; lib/pop.ts, `TravelLayer` in components/Travel.tsx), so the level arm between
 * HQ and a review, and the view traveling along it, are no longer drawn. What's here still hands
 * the move from one screen to the other (`Trip`, `setOff`, `canLeave`, the stand-ins, the review
 * folded to its headline) and recognizes swipes; the arm's own math (`courseOf`, `cameraAt`,
 * `armReach` and the like) is kept but unused. What follows describes the move as it was.
 *
 * Moving between HQ and a review, in 3D (the owner asked for this in December 2026, then for both
 * screens to stay in view, joined by an arm that runs only straight across, and then for the view to
 * pull back only half as far and never pause on the way). HQ lives in the middle, product reviews
 * to its right and post reviews (and those with nothing to verify) to its left (the owner asked for
 * this in December 2026: `Side`, `sideOf`), each joined to HQ by a 3D pipe: an arm that runs
 * level, straight across, from the end of the review's row on its side into the facing side of the
 * review's screen, near the top of its title. The row and the title are at different heights on their
 * own screens, so the review's screen sits higher or lower than HQ (as far as it takes for the arm
 * to run level), and the view travels to it on a slant.
 *
 * Tapping a review on HQ sets the view off along the arm in one unbroken move: it pulls back a
 * little and travels across and down (or up), then closes in on the review's screen until it fills
 * the phone, without ever stopping on the way. The review's screen travels as just its headline,
 * folded up the way it folds when Similar Products or Trending Posts opens, and unfolds once it's
 * there; going back to HQ, it folds up first, and the same move runs backward. Neither screen
 * fades: both are drawn whole the whole way, HQ inside a glass frame that shows while the view is
 * pulled back, and the review as just its glass headline, with no empty screen around it.
 *
 * HQ and the review are separate screens, so each draws the other as it looks (a stand-in) where it
 * sits in the world. The screen the move starts on plays all of it, so nothing it waits for (a
 * screen opening, a review loading) can hold it up; once the view is there, the screens change over,
 * the other one opening with no animation of its own, looking just as its stand-in did. The move is
 * set off for the other screen as it starts, so one already open underneath can get ready out of
 * sight. No React Native imports, so it is unit-tested.
 */
import type { Point } from "./tree3d";
import type { RecordSummary } from "./types";

export const TRAVEL = {
  /** The gap between HQ and the reviews, in screen widths: the arm crosses it. */
  gap: 0.25,
  /** The whole move, from one screen to the other (ms). */
  ms: 1640,
  /**
   * How far the view pulls back at the middle, as a share of the way to having both screens whole
   * in view: half (the owner asked for half as far as that in December 2026).
   */
  pullBack: 0.5,
  /** Room left around the two screens when they would both be in view (points). */
  room: 10,
  /** The furthest the view pulls back: the screens never get smaller than this. */
  minScale: 0.3,
  /**
   * Going back to HQ, the review's screen folds up into its headline first; the move sets off this
   * share of the way through the fold, as a child's screen grows from part of the way through it.
   */
  foldLead: 0.6,
  /** Back on HQ, how long its stars take to glide back to where its list has them (ms). */
  settleMs: 840,
  /** The corners of HQ's glass frame while the view is pulled back (points, at full size). */
  corner: 26,
  /** A review's screen's left side is this far from the phone's left edge (Tree3D's FLAT_X). */
  edge: 14,
  /**
   * How far below the top of a review's page its arm meets its screen: the middle of its headline
   * when its title is one line long, and near the top of a longer one. Always the same, so the arm
   * lines up with it before the screen has been seen.
   */
  attach: 54,
  /** A row's right end is this far from the phone's right edge (HQ's list padding). */
  rowInset: 12,
  /** The middle of HQ's first row, below the top of its page: where the arm goes for a review whose row isn't known. */
  firstRow: 160,
  /** Rows (and a review's title) nearer than this to the top or bottom of the page have the arm drawn this far in, so it stays on screen. */
  margin: 40,
  /** A move set off longer ago than this is forgotten (ms). */
  stale: 5000,
};

/**
 * Which side of HQ a review's screen sits on: product reviews on the right (1), post reviews and
 * those with nothing to verify on the left (-1) (the owner asked for this in December 2026).
 */
export type Side = 1 | -1;

/** The side a review's screen sits on, by its kind (`scoopKind` in lib/tree.ts). */
export function sideOf(kind: "products" | "posts" | "nothing"): Side {
  return kind === "products" ? 1 : -1;
}

/** A page (the part of a screen under its title bar) in the window: it is as wide as the phone. */
export interface Box {
  top: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clamp01 = (t: number) => clamp(t, 0, 1);
/** Eases in and out: slow away, steady in the middle, slow to a stop, with no pause anywhere between. */
export const ease = (t: number) => (1 - Math.cos(Math.PI * clamp01(t))) / 2;
/** How far the view has pulled back (0 at either screen, exactly, 1 at the middle), rising and falling smoothly. */
const bump = (t: number) => {
  if (t <= 0 || t >= 1) return 0;
  const s = Math.sin(Math.PI * t);
  return s * s;
};
const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** How far apart HQ and a review's screen are, left edge to left edge (points). */
export function span(width: number): number {
  return width * (1 + TRAVEL.gap);
}

/** A move between HQ and a review, set off by one screen for the next one to finish. All in the window's points. */
export interface Trip {
  /** Where it's going. */
  to: "scoop" | "hq";
  /** The review opened (going to it) or left (going to HQ); null: whichever review the main screen shows. */
  id: string | null;
  /** Which side of HQ the review's screen sits on. */
  side: Side;
  /** Where the arm leaves HQ: the end of the review's row on its side, with HQ as it is (or will be) at rest. */
  row: Point;
  /** How tall the review's row is (points), for the review popping out of it and going back into it (lib/pop.ts). */
  rowH?: number;
  /** Where the arm meets the review's screen, with its page at rest: the side facing HQ, near the top of its headline (`attachPoint`). */
  attach: Point;
  /** HQ's page and the review's page. */
  hq: Box;
  scoop: Box;
  /** How far HQ's list is scrolled, as it is (or will be) at rest. A review's page is always at its top while moving. */
  hqScroll: number;
  /** When the move was set off (ms since 1970). */
  at: number;
}

/**
 * Where everything is in the world for a move: HQ's page where it is at rest in the window, the
 * review's page `off` to the right (or left) and down (up when negative) from where it is at rest, so
 * the arm runs level; and the view, traveling from HQ to the review, pulled back most at the middle
 * (the screens `small` there).
 */
export interface Course {
  width: number;
  /** Where the review's page sits, from its place at rest: one screen and the gap to the right (or left), and down by how far the row is below its title. */
  off: Point;
  /** The middle of the view, which the view pulls back toward. */
  mid: Point;
  /** How small the screens are at the middle of the move. */
  small: number;
  /** The arm, level: from HQ's row (`x0`) to the review's screen (`x1`, left of `x0` for a review on the left), at `y`, in the world. */
  arm: { x0: number; x1: number; y: number };
}

export function courseOf(trip: Trip, width: number): Course {
  const across = trip.side * span(width);
  const down = trip.row.y - trip.attach.y;
  // The part of the window both pages show in: the view pulls back about its middle.
  const vTop = Math.max(trip.hq.top, trip.scoop.top);
  const vBottom = Math.max(vTop + 1, Math.min(trip.hq.top + trip.hq.h, trip.scoop.top + trip.scoop.h));
  const mid = { x: width / 2, y: (vTop + vBottom) / 2 };
  // Both pages as they sit in the world, and the room they take together.
  const top = Math.min(trip.hq.top, trip.scoop.top + down);
  const bottom = Math.max(trip.hq.top + trip.hq.h, trip.scoop.top + trip.scoop.h + down);
  const wide = Math.abs(across) + width;
  const tall = Math.max(1, bottom - top);
  const room = 2 * TRAVEL.room;
  // As small as the screens would have to be for both to be whole in view, then only part of the way there.
  const whole = clamp(Math.min((width - room) / wide, (vBottom - vTop - room) / tall), TRAVEL.minScale, 1);
  const small = 1 - TRAVEL.pullBack * (1 - whole);
  return {
    width,
    off: { x: across, y: down },
    mid,
    small,
    arm: { x0: trip.row.x, x1: across + trip.attach.x, y: trip.row.y },
  };
}

/**
 * Where the view is at `p` through the move (0: on HQ, 1: on the review): how far it has moved
 * across and down from HQ (`pan`), and how big the screens are (`scale`). One unbroken move, easing
 * away from one screen and into the other, pulling back as it goes and closing in again, with no
 * pause at the middle.
 */
export function cameraAt(p: number, k: Course): { pan: Point; scale: number } {
  const e = ease(p);
  return { pan: { x: k.off.x * e, y: k.off.y * e }, scale: Math.pow(k.small, bump(p)) };
}

/** How far the view has pulled back at `p` (0: at rest, on a screen; 1: at the middle). */
export function zoomAt(p: number, k: Course): number {
  return k.small >= 0.999 ? 0 : bump(p);
}

/**
 * How to draw a screen's page (and whatever it holds of the world) at `p`, as React Native's
 * transform about the middle of the page (translate, then scale): `box` is the page in the window,
 * and `at` where the page's own things sit in the world, from where they are at rest (HQ: none;
 * the review's page: `off`). At rest on its own screen, it's no move at all.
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
 * How far HQ's stars, drifted as its list scrolled, have glided back to where a review's sky has
 * them (0: as drifted, on HQ at rest; 1: by the middle of the move, and from then on), so the sky
 * doesn't jump when the screens change over.
 */
export function skyAt(p: number): number {
  return smooth(2 * p);
}

/** How far along a move toward `to` is at `p` (0 where it starts, 1 where it ends). */
const along = (p: number, to: "scoop" | "hq") => clamp01(to === "scoop" ? p : 1 - p);

/**
 * How much of the arm is lit (0–1 of its length), from the end the move starts at: a light runs
 * along it ahead of the view, from the row to the review (or back), and gets there just before the
 * middle of the move, where both screens are in view.
 */
export function armReach(p: number, to: "scoop" | "hq"): number {
  return smooth((along(p, to) - 0.05) / 0.42);
}

/** The light along the arm fades as the move ends, back to metal like the rest of the pipes. */
export function litOpacity(p: number, to: "scoop" | "hq"): number {
  return 1 - smooth((along(p, to) - 0.84) / 0.16);
}

/** The arm comes out of the row as the move leaves HQ, and goes back into it as it arrives there. */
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
 * (straight lines between the samples): `n` steps across 0–1, with the middle among them.
 */
export function sampled(f: (p: number) => number, n = 64): { inputRange: number[]; outputRange: number[] } {
  const steps = Math.max(2, Math.round(n / 2) * 2);
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return { inputRange, outputRange: inputRange.map((p) => f(p)) };
}

/** Where a row's arm leaves it on a page `height` points tall: its end on the review's side (right, or left), kept on screen. */
export function rowEnd(y: number, width: number, height: number, side: Side = 1): Point {
  const lo = TRAVEL.margin;
  const hi = Math.max(lo, height - TRAVEL.margin);
  return { x: side === 1 ? width - TRAVEL.rowInset : TRAVEL.rowInset, y: clamp(y, lo, hi) };
}

/**
 * Where the arm meets a review's screen, in the window: the side facing HQ (its left side for a
 * review on the right, its right side for one on the left), near the top of its title, with its page in
 * `box` (it's always scrolled to the top while moving).
 */
export function attachPoint(box: Box, width: number, side: Side = 1): Point {
  return { x: side === 1 ? TRAVEL.edge : width - TRAVEL.edge, y: box.top + TRAVEL.attach };
}

// ---- Dragging away from a review, by hand ----

/**
 * Swiping between screens moves the view through the 3D sky, along the arm, in step with the finger
 * (the owner asked for this in December 2026: screens must never slide over one another, as the
 * iPhone's own swipe back made them). A drag that starts at either side edge of a review's page and
 * goes across sets the view off toward HQ: the review folds to its headline as the drag begins, and
 * the view pulls back and travels as far as the finger has gone. Let go far enough along, or with
 * a flick, and it carries on to HQ; otherwise it comes back and the review unfolds. A drag that
 * starts in the middle of the page still turns the tree. Pulling the page well past its top or its
 * bottom and letting go goes to HQ too, so a swipe in any direction does.
 */
export const SWIPE = {
  /** A drag has to start this near a side edge of the page (points). */
  edge: 36,
  /** ...and go this far across before it counts (points). */
  grab: 10,
  /** The whole move takes a drag this far across (screen widths). */
  across: 0.7,
  /** Let go at least this far through, and the move carries on to HQ. */
  commit: 0.3,
  /** ...or with a flick this fast, the way the drag was going (points per ms). */
  flick: 0.45,
  /** The rest of the move, after letting go, takes at least this long (ms). */
  minMs: 360,
  /** How far past its top or bottom the page has to be pulled, and let go, to leave for HQ (points). */
  pull: 80,
  /** On HQ, a swipe across this far changes section (points). */
  section: 56,
  /**
   * A level drag that starts in the middle of a review's page turns the tree; once it has gone this
   * far across (points), the view sets off for HQ, so a swipe anywhere on the page leaves it.
   */
  takeover: 90,
  /** ...or at once, when it's a quick swipe: this fast (points per ms), having gone at least this far (points). */
  quick: 0.9,
  quickGrab: 24,
};

/** Which way a drag that starts at `x0` goes across the page: rightward from the left edge (1), leftward from the right edge (-1); null in the middle. */
export function fromEdge(x0: number, width: number): 1 | -1 | null {
  if (!Number.isFinite(x0)) return null;
  if (x0 <= SWIPE.edge) return 1;
  if (x0 >= width - SWIPE.edge) return -1;
  return null;
}

/** Whether a drag from an edge has gone across far enough, and level enough, to be a swipe away. */
export function swipeStarts(dx: number, dy: number, dir: 1 | -1): boolean {
  return dx * dir > SWIPE.grab && Math.abs(dx) > Math.abs(dy);
}

/**
 * Whether a drag on a review's page has become a swipe away to HQ, and which way it goes across (1
 * rightward, -1 leftward); null while it hasn't (it turns the tree, or scrolls the page). From a
 * side edge it's a swipe as soon as it goes across; from the middle of the page, once it has turned
 * the tree as far as `SWIPE.takeover`, or straight away when it's quick (the owner asked in December 2026
 * that swiping keeps moving between screens on a review's page). `x0`: where the finger came down;
 * `vx`: how fast it's going across (points per ms).
 */
export function swipeTakes(x0: number, dx: number, dy: number, vx: number, width: number): 1 | -1 | null {
  const edge = fromEdge(x0, width);
  if (edge !== null && swipeStarts(dx, dy, edge)) return edge;
  const across = Math.abs(dx);
  if (!across) return null;
  const far = across >= SWIPE.takeover && across > 1.5 * Math.abs(dy);
  const quick = Math.abs(vx) >= SWIPE.quick && across >= SWIPE.quickGrab && across > 2 * Math.abs(dy);
  return far || quick ? (dx > 0 ? 1 : -1) : null;
}

/** How far through the move a drag `dx` points across has taken the view (0: still on the review; never quite 1). */
export function swipeProgress(dx: number, dir: 1 | -1, width: number): number {
  return clamp((dx * dir) / Math.max(1, width * SWIPE.across), 0, 0.97);
}

/** Whether a drag let go `progress` through, moving at `vx` points per ms, carries on to HQ. */
export function swipeCommits(progress: number, vx: number, dir: 1 | -1): boolean {
  if (vx * dir < -SWIPE.flick / 2) return false;
  return progress >= SWIPE.commit || vx * dir >= SWIPE.flick;
}

/** How long the rest of the move takes once the drag is let go, with `left` (0–1) of it to go. */
export function swipeMs(left: number): number {
  return Math.round(Math.max(SWIPE.minMs, TRAVEL.ms * clamp01(left)));
}

/** Which way a swipe across HQ's list changes section: to the one on the right (1) for a swipe leftward, on the left (-1) for one rightward; 0 for none. */
export function sectionSwipe(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE.section || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

// ---- How HQ looks, for its stand-in on a review's screen ----

/**
 * HQ as it was last seen, so a review's screen can draw it, whole, during the move: its list, how
 * far it was scrolled, where it was in the window, and how its list is laid out (the room above its
 * header, the header's height, each row's height, the room between rows, all measured).
 */
export interface HqLook {
  /** Every review on the server's list (for a HQ that opens fresh). */
  reports: RecordSummary[] | null;
  /** The reviews listed, in the section shown and after the search. */
  rows: RecordSummary[];
  scroll: number;
  box: Box | null;
  padTop: number;
  /** The header (the in-progress block while a review runs, the search box, the line over the Trending feed) and the room under it. */
  headerH: number;
  rowH: number;
  gap: number;
  /** How much lower the rows really were than the layout puts them (measured when it was left). */
  shift: number;
  error: string | null;
  /** HQ is open (on top or underneath): only it says how it looks. */
  open: boolean;
}

let hqSeen: HqLook = { reports: null, rows: [], scroll: 0, box: null, padTop: 10, headerH: 161, rowH: 38, gap: 9.6, shift: 0, error: null, open: false };

/** HQ as it was last seen. */
export function hqLook(): HqLook {
  return hqSeen;
}

/** Notes how HQ looks now. */
export function keepHqLook(patch: Partial<HqLook>): void {
  hqSeen = { ...hqSeen, ...patch };
}

/** The top of row `i` of HQ's list, below the top of the list's content (with its measured shift, unless `raw`). */
export function rowTop(look: HqLook, i: number, raw = false): number {
  return look.padTop + look.headerH + look.gap + i * (look.rowH + look.gap) + (raw ? 0 : look.shift);
}

/** The rows of HQ in view on a page `h` points tall when its list is scrolled `scroll` points, each with its top below the top of the page. */
export function rowsInView(look: HqLook, scroll: number, h: number): { row: RecordSummary; top: number }[] {
  const out: { row: RecordSummary; top: number }[] = [];
  look.rows.forEach((row, i) => {
    const top = rowTop(look, i) - scroll;
    if (top + look.rowH > 0 && top < h) out.push({ row, top });
  });
  return out;
}

/**
 * Where the arm leaves HQ for review `id`: its row's end on `side` in the window (kept on screen),
 * with the list scrolled `scroll` points and the page in `box`; null when it isn't listed.
 */
export function rowPoint(look: HqLook, id: string | null, scroll: number, width: number, box: Box, side: Side = 1): Point | null {
  const i = id ? look.rows.findIndex((r) => r.id === id) : -1;
  if (i < 0) return null;
  const end = rowEnd(rowTop(look, i) - scroll + look.rowH / 2, width, box.h, side);
  return { x: end.x, y: end.y + box.top };
}

/** A review's summary as HQ lists it, if it does. */
export function summaryOf(id: string | null): RecordSummary | null {
  if (!id) return null;
  return hqSeen.rows.find((r) => r.id === id) ?? hqSeen.reports?.find((r) => r.id === id) ?? null;
}

// ---- How each review's screen looks, for the move to it from HQ ----

/** A review's screen as it was last seen: which review, where its page is, and which side of HQ it sits on. */
export interface ScoopLook {
  id: string;
  box: Box | null;
  side?: Side;
}

const scoopsSeen = new Map<string, ScoopLook>();

/** Notes how a review's screen looks: by its id, or "main" for the main screen (which shows the running or most recent review). */
export function keepScoopLook(key: string, look: ScoopLook): void {
  scoopsSeen.set(key, look);
}

export function scoopLook(key: string): ScoopLook | null {
  return scoopsSeen.get(key) ?? null;
}

// ---- Handing a move from one screen to the next ----

let pending: Trip | null = null;

const listeners = new Set<(trip: Trip) => void>();

/**
 * Sets off a move, as it starts: the screen it goes to, if it's already open underneath, gets ready
 * out of sight, and shows once the move is there.
 */
export function setOff(trip: Trip): void {
  pending = trip;
  for (const l of listeners) l(trip);
}

/** Hears every move set off (the screen it goes to gets ready for it). Returns a function that stops listening. */
export function onSetOff(listener: (trip: Trip) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The move coming to this screen, if there is one: to HQ, or to the review `id` (or any review, when the move names none). */
export function tripFor(to: "scoop" | "hq", id: string | null, now = Date.now()): Trip | null {
  const t = pending;
  if (!t || t.to !== to || now - t.at > TRAVEL.stale) return null;
  if (to === "scoop" && t.id && id && t.id !== id) return null;
  return t;
}

/**
 * Whether a move goes to this review's screen: one that names no review goes to the main screen, one
 * that names a review to that review's own screen.
 */
export function tripGoesTo(trip: Trip | null, id: string | null, main: boolean, now = Date.now()): boolean {
  if (!trip || trip.to !== "scoop" || now - trip.at > TRAVEL.stale) return false;
  return trip.id === null ? main : !main && trip.id === id;
}

/** The move set off and not yet finished, if there is one. */
export function pendingTrip(now = Date.now()): Trip | null {
  return pending && now - pending.at <= TRAVEL.stale ? pending : null;
}

/** The screen the move went to is showing (or the move was dropped): it's over. */
export function arrived(trip: Trip | null): void {
  if (trip && pending === trip) pending = null;
}

/**
 * Plays a move away from a screen, all of it, and resolves once the view is there, for the caller to
 * change screens. `fresh`: the screen it goes to opens new (scrolled to the top), rather than being
 * returned to as it was left.
 */
export type Leave = (to: { id: string | null; fresh?: boolean }) => Promise<Trip | null>;

const leavers: { hq: { key: string; leave: Leave } | null; scoop: { key: string; leave: Leave } | null } = { hq: null, scoop: null };

/**
 * The screen on top says how it leaves (HQ, or a review's screen); returns a function that stops
 * it, when that screen is no longer on top.
 */
export function canLeave(side: "hq" | "scoop", key: string, leave: Leave): () => void {
  leavers[side] = { key, leave };
  return () => {
    if (leavers[side]?.key === key) leavers[side] = null;
  };
}

/** How the screen on top leaves, if it's HQ (`hq`) or a review's screen (`scoop`) and can. */
export function leaverOf(side: "hq" | "scoop"): Leave | null {
  return leavers[side]?.leave ?? null;
}

/** Whether a route is a review's screen (the main screen shows one too). */
export function isScoopScreen(name: string): boolean {
  return name === "index" || name === "report/[id]";
}
