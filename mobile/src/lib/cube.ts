/**
 * The menu button's cube: 27 small spheres in a 3 × 3 × 3 block, seen from a little above and to one
 * side, swaying slowly. Placed with our own 3D math, like the tree (never native 3D transforms, which
 * stop nearby text being drawn on iOS). No React Native imports, so it is unit-tested.
 */

export const CUBE = {
  /** Points between the middles of neighboring spheres. */
  gap: 8,
  /** A sphere's diameter, in points, at the cube's middle. */
  ball: 5.4,
  /** How the cube is turned at rest (radians): to one side, and tipped toward you. */
  yaw: 0.62,
  pitch: 0.48,
  /** How far it sways to each side of that, and how long a sway there and back takes. */
  sway: 0.38,
  swayMs: 9000,
  /** How much bigger a sphere is for each gap it is nearer than the cube's middle. */
  depth: 0.13,
  /** The square the cube is drawn in, in points. */
  box: 34,
};

export interface Ball {
  /** Where it is in the block: -1, 0 or 1 across, down and toward you. */
  x: number;
  y: number;
  z: number;
}

/** The 27 spheres. */
export function cubeBalls(): Ball[] {
  const balls: Ball[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) balls.push({ x, y, z });
  return balls;
}

/**
 * Where a sphere is drawn with the cube turned `yaw` and tipped `pitch`: points right (`x`) and down
 * (`y`) of the cube's middle, how near it is in gaps (`z`, positive toward you), how big, and how bright.
 */
export function ballPose(b: Ball, yaw: number, pitch: number): { x: number; y: number; z: number; scale: number; alpha: number } {
  const x = b.x * Math.cos(yaw) + b.z * Math.sin(yaw);
  const back = -b.x * Math.sin(yaw) + b.z * Math.cos(yaw);
  const y = b.y * Math.cos(pitch) - back * Math.sin(pitch);
  const z = b.y * Math.sin(pitch) + back * Math.cos(pitch);
  const far = Math.sqrt(3);
  return { x: x * CUBE.gap, y: y * CUBE.gap, z, scale: 1 + CUBE.depth * z, alpha: 0.55 + 0.45 * ((z + far) / (2 * far)) };
}

/** The cube's turn `p` of the way (0–1) through a sway: out to one side, back through rest, out to the other, and back. */
export function swayYaw(p: number): number {
  return CUBE.yaw + CUBE.sway * Math.sin(2 * Math.PI * p);
}

/** The spheres in the order they're drawn at rest: the farthest first, so nearer ones cover them. */
export function drawOrder(): Ball[] {
  return cubeBalls().sort((a, b) => ballPose(a, CUBE.yaw, CUBE.pitch).z - ballPose(b, CUBE.yaw, CUBE.pitch).z);
}
