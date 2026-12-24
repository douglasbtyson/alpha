/**
 * Whether Troolies is open, from anywhere in the app, like Settings (lib/settingsPanel.ts): the game
 * is a place in the 3D sky you fly into through Settings, not a page. No React Native imports, so it
 * is unit-tested.
 */

export const FLY = {
  /** Flying in through Settings, and back out (ms). */
  inMs: 1500,
  outMs: 1100,
  /** How far what you fly through grows as it passes you. */
  through: 2.1,
};

let open = false;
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
  set(true);
}

export function closeTroolies(): void {
  set(false);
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
