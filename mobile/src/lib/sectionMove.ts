/**
 * Moving between HQ's sections, Posts, HQ and Products, through the 3D sky (the owner asked for
 * this in December 2026, in place of rows that slid a little with a tick: "a natural 3D transition
 * just like selecting a post or product"). The sections sit side by side in the sky, Posts on HQ's
 * left and Products on its right. A change of section is one unbroken move: the view pulls back, so
 * the section you're on shows as a glass screen with rounded corners, pans across to the next one,
 * fastest at the middle, and closes in on it until it fills the page, while the stars sweep the
 * other way. Both screens are drawn the whole way and neither fades.
 *
 * It is drawn with flat scales and slides only (never native 3D transforms), and it plays by itself
 * once set off: it never follows the finger. No React Native imports, so it is unit-tested.
 */
export const SECTION_MOVE = {
  /** The whole move (ms). */
  ms: 1280,
  /** How far the view pulls back at the middle: the screens are this much smaller. */
  pullBack: 0.24,
  /** The room between two sections' screens, as a share of the page's width. */
  gap: 0.1,
  /** The screens' rounded corners while the view is pulled back (points). */
  corner: 26,
  /** How far each layer of stars sweeps for one section, far to near (points). */
  stars: [12, 26, 48],
  /** How many rows the next section's screen draws before the list itself takes over. */
  rows: 14,
};

/** How far apart two neighboring sections' screens are, for a page this wide (points). */
export function sectionSpan(width: number): number {
  return Math.round(width * (1 + SECTION_MOVE.gap));
}

/** How big the screens are drawn `t` of the way through the move (0 to 1): full size at both ends, smallest at the middle. */
export function moveScale(t: number): number {
  const q = Math.min(1, Math.max(0, t));
  return 1 - SECTION_MOVE.pullBack * Math.sin(Math.PI * q);
}

/**
 * Where the two screens are `t` of the way through a move toward `way` (1: to the section on the
 * right, -1: to the one on the left): the one you're leaving (`own`) and the one you're going to
 * (`other`), in points across from the page's own place.
 */
export function moveShift(t: number, way: 1 | -1, width: number): { own: number; other: number } {
  const q = Math.min(1, Math.max(0, t));
  const span = sectionSpan(width);
  return { own: -way * q * span || 0, other: way * (1 - q) * span || 0 };
}

/** How much of the glass frame around each screen shows `t` of the way through: none at rest, all of it while pulled back. */
export function frameAt(t: number): number {
  const q = Math.min(1, Math.max(0, t));
  return Math.min(1, Math.min(q, 1 - q) / 0.14);
}

/** `points` samples of a curve over 0 to 1, for an animated value to follow. */
export function sampledCurve(f: (t: number) => number, points = 13): { inputRange: number[]; outputRange: number[] } {
  const inputRange = Array.from({ length: points }, (_v, i) => i / (points - 1));
  return { inputRange, outputRange: inputRange.map(f) };
}
