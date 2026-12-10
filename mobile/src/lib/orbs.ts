/**
 * Three spheres circling at the bottom of a running scoop's glass screen, to show it's still
 * loading (the owner asked for these, prominent, in December 2026). They orbit a tilted ring drawn
 * with our own 3D math, never native 3D transforms (on iOS those stop nearby text being drawn):
 * each sphere's place, size and brightness come from its depth on the ring, so the one in front is
 * bigger, brighter and lower. No React Native imports, so it is unit-tested.
 */

export const ORBS = {
  count: 3,
  /** One turn of the ring (ms). */
  turnMs: 1800,
  /** The ring's radius, and how far it is tipped toward you (0: seen edge on). */
  radius: 42,
  tilt: 0.3,
  /** A sphere's diameter at the ring's middle depth. */
  size: 21,
  /** How much bigger in front, and smaller behind (a share of its size). */
  depthScale: 0.38,
  /** How bright a sphere is at the back of the ring, and in front. */
  backOpacity: 0.45,
  /** Points a turn is sampled at, for the animation. */
  samples: 36,
} as const;

export interface OrbPose {
  /** From the ring's center (points): right, and down. */
  x: number;
  y: number;
  /** How far in front (1) or behind (-1) the ring's middle it is. */
  depth: number;
  scale: number;
  opacity: number;
}

/** Sphere `i` at `t` (0–1 of a turn). */
export function orbPose(i: number, t: number): OrbPose {
  const angle = 2 * Math.PI * (t + i / ORBS.count);
  const depth = Math.sin(angle);
  return {
    x: ORBS.radius * Math.cos(angle),
    y: ORBS.radius * ORBS.tilt * depth,
    depth,
    scale: 1 + ORBS.depthScale * depth,
    opacity: ORBS.backOpacity + (1 - ORBS.backOpacity) * ((depth + 1) / 2),
  };
}

/** Sphere `i` sampled over one turn: the input and outputs for the animation's interpolations. */
export function orbTrack(i: number): { at: number[]; x: number[]; y: number[]; scale: number[]; opacity: number[] } {
  const at = Array.from({ length: ORBS.samples + 1 }, (_, k) => k / ORBS.samples);
  const poses = at.map((t) => orbPose(i, t));
  return { at, x: poses.map((p) => p.x), y: poses.map((p) => p.y), scale: poses.map((p) => p.scale), opacity: poses.map((p) => p.opacity) };
}

/** The room the ring needs (points), with the front sphere at its biggest. */
export function orbBox(): { width: number; height: number } {
  const biggest = ORBS.size * (1 + ORBS.depthScale);
  return { width: Math.ceil(2 * ORBS.radius + biggest), height: Math.ceil(2 * ORBS.radius * ORBS.tilt + biggest) };
}
