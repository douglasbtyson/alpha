/**
 * Whether Troolies is open, from anywhere in the app, like Settings (lib/settingsPanel.ts): the game
 * is a place in the 3D sky you fly into through Settings, not a page. No React Native imports, so it
 * is unit-tested.
 */

export const FLY = {
  /** Flying in through Settings, and back out (ms). */
  inMs: 1500,
  outMs: 1500,
  /** How far what you fly through grows as it passes you. */
  through: 2.1,
  /** Leaving: the game's screen is back in its card by then (0 to 1 of the way), and fades into it from there to there. */
  backBy: 0.84,
  fadeFrom: 0.72,
  fadeTo: 0.96,
  /** With no card to go back into, it shrinks to this. */
  away: 0.3,
  /** How round the card in Settings is, and the game's screen on its way back into it. */
  round: 18,
};

/** Somewhere on the screen: its top left corner, and its size. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The game's name on a screen, in its middle: where its line starts, and how tall its lettering is. */
export interface NameAt {
  y: number;
  size: number;
}

/** The card in Settings the game was opened from, and where the name is on it. */
export interface CameFrom {
  card: Spot;
  name: NameAt;
}

let open = false;
let from: CameFrom | null = null;
let title: NameAt | null = null;
const listeners = new Set<() => void>();

export function trooliesOpen(): boolean {
  return open;
}

function set(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const tell of [...listeners]) tell();
}

export function openTroolies(): void {
  if (!open) from = null;
  set(true);
}

/** The card in Settings that was tapped, for the way back. (A link opens the game with none.) */
export function cameFrom(card: CameFrom): void {
  from = card;
}

/** What Oo wears changed while the game was open, and the card with it: it's taller by this much now, and its name as much lower. */
export function cardGrew(by: number): void {
  if (from) from = { card: { ...from.card, h: from.card.h + by }, name: { ...from.name, y: from.name.y + by } };
}

/** `back`: into the card it was opened from; not when you leave it for another page. */
export function closeTroolies(back = true): void {
  if (!back) from = null;
  set(false);
}

/** Where the game's name is while its title screen shows; null anywhere else in the game. */
export function titleAt(at: NameAt | null): void {
  title = at;
}

/** Tells `listener` whenever the game opens or closes; returns how to stop. */
export function onTroolies(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether going from one page to another under the open game closes it: a notification tapped or a
 * review shared does. The app's own steps as it opens don't: a link to the game giving way to the main
 * screen (app/troolies.tsx), and the main screen to HQ (app/index.tsx).
 */
export function closesOn(from: string, to: string): boolean {
  if (from === to || from === "/troolies" || to === "/troolies") return false;
  return !(from === "/" && to === "/history");
}

/** How visible the app is `t` of the way in (0: the app as usual, 1: in the game): it has passed you before the game appears. */
export function appOpacity(t: number): number {
  return Math.max(0, Math.min(1, 1 - (t - 0.12) / 0.38));
}

/** How big the app is drawn `t` of the way in: it comes toward you slowly, then rushes past. */
export function appScale(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 + (FLY.through - 1) * k * k;
}

/** How visible the game is `t` of the way in. */
export function gameOpacity(t: number): number {
  return Math.max(0, Math.min(1, (t - 0.18) / 0.3));
}

/**
 * The way out: you back out of the game, and its screen (`w` by `h`) shrinks into the card in Settings
 * it came out of, its name landing on the card's own name. At the end it's drawn at `k` of its size,
 * moved by `x` and `y`, and all of it that's outside of the card is cut away.
 */
export interface WayOut {
  w: number;
  h: number;
  k: number;
  x: number;
  y: number;
  card: Spot | null;
  /** The middle of the card (or of the screen, with none), which everything behind comes back around. */
  at: { x: number; y: number };
  /** How much bigger than it is everything behind starts out: as if you'd been in the card. */
  behind: number;
}

/** The way out of a screen this big: back into the card, from the title screen; without a card, or from anywhere else in the game, away into the distance. */
export function wayOut(screen: { w: number; h: number }, came = from, name = title): WayOut {
  const { w, h } = screen;
  const mid = { x: w / 2, y: h / 2 };
  if (!came || !name || came.card.w <= 0) return { w, h, k: FLY.away, x: 0, y: 0, card: null, at: mid, behind: 1.3 };
  const { card } = came;
  const k = came.name.size / name.size;
  const at = { x: card.x + card.w / 2, y: card.y + card.h / 2 };
  return { w, h, k, x: at.x - mid.x, y: came.name.y - (mid.y + (name.y - mid.y) * k), card, at, behind: Math.max(1, Math.min(1.6, 1 / k)) };
}

/** Setting off gently, soon quick, and coming to rest softly: how far along the way back you are, `u` of the time gone. */
function backing(u: number): number {
  const x = Math.max(0, Math.min(1, u / FLY.backBy));
  return 1 - (1 - x) ** 3 * (1 + 3 * x);
}

/**
 * Everything `u` of the way out (0: in the game; 1: back in the app): how big the game's screen is
 * drawn and how far it has moved, how much of it is cut away at the top, the bottom and either side (in
 * its own points), and how much bigger than usual everything behind is. That keeps step with it, so the
 * card is never seen around the screen that's landing on it.
 */
export function outAt(way: WayOut, u: number) {
  const p = backing(u);
  const { w, h, card } = way;
  const scale = 1 + (way.k - 1) * p;
  const x = way.x * p;
  const y = way.y * p;
  // Its edges go straight from the screen's to the card's.
  const own = (edge: number, mid: number, moved: number) => (edge - moved - mid) / scale + mid;
  return {
    scale,
    x,
    y,
    top: card ? Math.max(0, own(card.y * p, h / 2, y)) : 0,
    bottom: card ? Math.max(0, h - own(h + (card.y + card.h - h) * p, h / 2, y)) : 0,
    side: card ? Math.max(0, own(card.x * p, w / 2, x)) : 0,
    opacity: Math.max(0, Math.min(1, (FLY.fadeTo - u) / (FLY.fadeTo - FLY.fadeFrom))),
    behind: 1 + (way.behind - 1) * (1 - p),
  };
}
