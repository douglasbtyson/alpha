/**
 * Settings, in the 3D sky (the owner asked for this in December 2026, in place of a sheet that slid
 * up over the page): tapping the three gray bars at the top right zooms everything on screen out
 * to half its size, and the Settings screen, a glass screen, fades in in front of what was being
 * viewed (`SettingsPanel` in components/SettingsPanel.tsx, drawn by app/_layout.tsx). Closing it
 * runs that backward. This keeps whether it's open, from anywhere in the app. No React Native
 * imports, so it is unit-tested.
 */

export const PANEL = {
  /** How small everything behind the Settings screen gets: half (the owner asked for 50%). */
  zoom: 0.5,
  /** How much of the page behind still shows through once Settings is open: it fades out by half (the owner asked for 50% in December 2026). */
  dim: 0.5,
  /** Zooming out and fading the Settings screen in, and back (ms). */
  openMs: 680,
  closeMs: 520,
  /** The Settings screen fades in over this part of the zoom out (0-1), so the page is seen pulling back first. */
  fadeFrom: 0.25,
};

let open = false;
const listeners = new Set<() => void>();

/** Whether the Settings screen is open. */
export function settingsOpen(): boolean {
  return open;
}

function set(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const tell of [...listeners]) tell();
}

/** Opens the Settings screen, over whatever page is showing. */
export function openSettings(): void {
  set(true);
}

export function closeSettings(): void {
  set(false);
}

/** Tells `listener` whenever Settings opens or closes; returns how to stop. */
export function onSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The page as the rest of the app should take it: "/settings" while the Settings screen is open
 * over it (so a review starting doesn't move the page under it, and the setup reminder doesn't cover
 * it), else the page itself.
 */
export function pageWith(path: string, settings: boolean): string {
  return settings ? "/settings" : path;
}

/** How big the page behind is drawn `t` of the way through opening (0: closed, full size; 1: open, half size). */
export function zoomAt(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - (1 - PANEL.zoom) * k;
}

/** How visible the page behind is `t` of the way through opening: fully at first, half once Settings is open. */
export function behindOpacity(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - (1 - PANEL.dim) * k;
}

/** How visible the Settings screen is `t` of the way through opening: nothing at first, then fading in. */
export function panelOpacity(t: number): number {
  return Math.max(0, Math.min(1, (t - PANEL.fadeFrom) / (1 - PANEL.fadeFrom)));
}
