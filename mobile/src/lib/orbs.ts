/**
 * Three spheres circling at the bottom of a running review's glass screen, to show it's still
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

/**
 * With no review in progress (the owner asked for this in December 2026), the spheres don't circle:
 * circling means something is loading. They rest where the ring stopped, one in front in the middle
 * and one behind on each side, and float there, each slowly rising and sinking and swaying a little,
 * out of step with the others.
 */
export const FLOAT = {
  /** Where on the ring they rest (a share of a turn): the first in front, in the middle. */
  at: 0.25,
  /** One slow rise and fall (ms). */
  ms: 4200,
  /** How far each rises and sinks, and sways sideways, at full size (points). */
  rise: 6.5,
  sway: 2,
} as const;

/** How far below the ring's middle the resting spheres' middle is (the one in front sits lower), so they float centered. */
function restMiddle(): number {
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < ORBS.count; i++) {
    const p = orbPose(i, FLOAT.at);
    const r = (ORBS.size * p.scale) / 2;
    top = Math.min(top, p.y - r);
    bottom = Math.max(bottom, p.y + r);
  }
  return (top + bottom) / 2;
}
const REST_MIDDLE = restMiddle();

/**
 * Sphere `i` floating, at `t` (0–1 of one rise and fall): where it rests on the stopped ring (the
 * three of them centered), plus its drift.
 */
export function floatPose(i: number, t: number): OrbPose {
  const rest = orbPose(i, FLOAT.at);
  const phase = 2 * Math.PI * (t + i / ORBS.count);
  // Up and down once, side to side twice: a lazy figure eight, never a circle.
  return { ...rest, x: rest.x + FLOAT.sway * Math.sin(2 * phase), y: rest.y - REST_MIDDLE + FLOAT.rise * Math.sin(phase) };
}

/** Sphere `i` floating, sampled over one rise and fall: the input and outputs for the animation's interpolations. */
export function floatTrack(i: number): { at: number[]; x: number[]; y: number[]; scale: number[]; opacity: number[] } {
  const at = Array.from({ length: ORBS.samples + 1 }, (_, k) => k / ORBS.samples);
  const poses = at.map((t) => floatPose(i, t));
  return { at, x: poses.map((p) => p.x), y: poses.map((p) => p.y), scale: poses.map((p) => p.scale), opacity: poses.map((p) => p.opacity) };
}

/**
 * A tap on the floating spheres jostles them (the owner asked for more of a jostle in December 2026,
 * on top of turning their drift round): each is knocked a little way out from the others, the one in
 * front up and the two behind out to their sides, grows a little, and springs back, overshooting and
 * bouncing a few times before it settles.
 */
export const JOSTLE = {
  /** How far each is knocked out (points, at full size), and how much bigger it gets there. */
  push: 14,
  grow: 0.24,
  /** The knock itself (ms), then the spring back: low friction, so it bounces. */
  outMs: 90,
  friction: 3.2,
  tension: 150,
} as const;

/** Which way sphere `i` is knocked when the floating spheres are tapped (a unit vector, right and down): away from the other two. */
export function jostleDir(i: number): { x: number; y: number } {
  const rest = orbPose(i, FLOAT.at);
  // The one in front goes up; the two behind go out to their sides, and a little down.
  const x = rest.x / ORBS.radius;
  const y = rest.depth > 0.5 ? -1 : 0.4;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** The room the ring needs (points), with the front sphere at its biggest. */
export function orbBox(): { width: number; height: number } {
  const biggest = ORBS.size * (1 + ORBS.depthScale);
  return { width: Math.ceil(2 * ORBS.radius + biggest), height: Math.ceil(2 * ORBS.radius * ORBS.tilt + biggest) };
}
