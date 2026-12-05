/**
 * The 3D evidence tree's geometry: what was scooped sits in a box at the top of a trunk, and every
 * branch of the scoop spreads out from the bottom of the trunk at the same height, in a ring, like
 * the spokes of an umbrella. We look down on the ring a little, so the front branches are lower and
 * larger and the back ones higher and smaller, and every branch stays in view. On its own the tree
 * only sways a few degrees (see sway.ts); dragging it turns and tips it, within strict limits (STEER),
 * and it never spins round. Opening a branch turns the ring to bring that branch to the front.
 *
 * Drawing it is ordinary 2D views placed by these projections (no WebGL, and no native 3D
 * transforms, which can stop nearby text being drawn on iOS). World units are points, y down.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const RING = {
  /** How far we look down on the ring (about 41°). */
  pitch: 0.72,
  /** Camera distance: smaller is stronger perspective. */
  distance: 950,
  /** A branch's card (see cardWidth). */
  cardW: 112,
  cardH: 52,
  /** A card that also shows a few scores or flags under its name (Signals, Authenticity). */
  tallCardH: 74,
  /** The ring's radius, which shrinks on narrow screens so the side cards fit. */
  maxRadius: 132,
  minRadius: 72,
  /** The largest a front card's position spreads with perspective. */
  maxScale: 1.16,
  /** Cards grow and shrink with distance, but only this much, so text stays readable. */
  minCardScale: 0.84,
  maxCardScale: 1.08,
};

/** Cards are wider when there are only a few branches, and narrower when there are many, so neighbors overlap less. */
export function cardWidth(n: number): number {
  if (n <= 3) return 152;
  return n <= 6 ? RING.cardW : Math.max(94, RING.cardW - (n - 6) * 6);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Where branch i of n sits around the ring, in radians: 0 is straight toward you. The first branch
 * is nearest you (front and center, or front left when there's an even number), and the rest go
 * around the left side, across the back and down the right side. None sits straight behind the trunk.
 */
export function ringAngle(i: number, n: number): number {
  if (n <= 1) return 0;
  return n % 2 ? (-2 * i * Math.PI) / n : -((2 * i + 1) * Math.PI) / n;
}

/** How far to turn the whole ring (radians) to bring branch i of n to the front and center. */
export function frontSpin(i: number, n: number): number {
  return -ringAngle(i, n);
}

/** The ring's radius for a stage this wide: the side cards just fit. */
export function ringRadius(width: number, cardW = RING.cardW): number {
  return clamp(width / 2 - (cardW / 2) * RING.maxScale - 4, RING.minRadius, RING.maxRadius);
}

/** How long the trunk is, so the cards at the back of the ring clear the subject box above them. */
export function trunkLength(radius: number, cardH = RING.cardH): number {
  return (radius * Math.sin(RING.pitch) + cardH / 2 + 18) / Math.cos(RING.pitch);
}

/** A point on the ring. */
export function ringPoint(angle: number, radius: number, y: number): Vec3 {
  return { x: radius * Math.sin(angle), y, z: radius * Math.cos(angle) };
}

/** Turns a point about the trunk (yaw), then tips it toward you about a level through `pivotY` (pitch). */
export function rotate(p: Vec3, yaw: number, pitch: number, pivotY: number): Vec3 {
  const x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
  const z1 = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
  const dy = p.y - pivotY;
  return { x, y: pivotY + dy * Math.cos(pitch) + z1 * Math.sin(pitch), z: -dy * Math.sin(pitch) + z1 * Math.cos(pitch) };
}

export interface View3D {
  /** Screen x of the trunk. */
  cx: number;
  /** Shifts the whole picture down the screen. */
  top: number;
  /** Camera distance. */
  distance: number;
  /** The y the tree tips about (the ring). */
  pivotY: number;
  /** How far out the furthest point can be, for depth (0 = back, 1 = front). */
  reach: number;
}

export interface Projected {
  x: number;
  y: number;
  /** Perspective size: above 1 is nearer than the trunk. */
  scale: number;
  depth: number;
}

export function project(p: Vec3, v: View3D): Projected {
  const scale = v.distance / Math.max(1, v.distance - p.z);
  return {
    x: v.cx + p.x * scale,
    y: v.top + v.pivotY + (p.y - v.pivotY) * scale,
    scale,
    depth: clamp((p.z + v.reach) / (2 * v.reach), 0, 1),
  };
}

/**
 * Dragging the tree turns it about its trunk and tips it, within strict limits, and the subject box
 * stays put at the top, in the middle. Degrees.
 */
export const STEER = {
  /** The most it turns left or right. */
  yaw: 28,
  /** The most it tips toward a view from above, and toward a view from the side. */
  pitchUp: 6,
  pitchDown: 14,
  /** Degrees per point of drag. */
  yawPerPoint: 0.22,
  pitchPerPoint: 0.12,
  /** After you let go, it holds still this long (ms), then turns back to face you. */
  holdMs: 1200,
  /** How quickly it turns back: about two thirds of the way in this time (ms). */
  returnMs: 260,
};

/** A soft limit: follows the drag at first, then resists more and more, and never goes past `limit`. */
export function soften(raw: number, limit: number): number {
  return limit * Math.tanh(raw / limit);
}

/** The turn and tip (degrees) for how far the tree has been dragged (degrees before the limits). */
export function steerFor(raw: { yaw: number; pitch: number }): { yaw: number; pitch: number } {
  return { yaw: soften(raw.yaw, STEER.yaw), pitch: soften(raw.pitch, raw.pitch >= 0 ? STEER.pitchUp : STEER.pitchDown) };
}

/** Where a line from `from` toward the middle of a `w` × `h` box centered on `to` meets the box's edge. */
export function edgePoint(from: { x: number; y: number }, to: { x: number; y: number }, w: number, h: number): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const t = Math.min(1, dx ? w / 2 / Math.abs(dx) : Infinity, dy ? h / 2 / Math.abs(dy) : Infinity);
  return { x: to.x - dx * t, y: to.y - dy * t };
}

/**
 * A finished scoop's child screens, the Full Scoop and its alternatives (Top Alternatives or
 * Alternative Sources): small glass screens side by side under the scoop's screen, each hanging from
 * the middle of its bottom edge on a diagonal arm. They sit a little in front of the scoop's screen,
 * so when the tree turns they shift a little with it and the arms swing. Tapping one opens the next
 * screen under them, grown out of it.
 */
export const CHILDREN = {
  /** A child screen's height, and the room above it for the arms, up to the scoop's screen. */
  h: 46,
  arm: 40,
  /** The widest a child screen gets, the room between two, and their distance from the sides of the phone. */
  maxW: 172,
  gap: 14,
  edge: 14,
  /** How far in front of the scoop's screen they sit (points). */
  front: 50,
  /** Where an arm meets its child: this share of the way from the child's middle toward the trunk. */
  attach: 0.3,
  /** The room between the children and the screen one of them opens. */
  open: 22,
};

/** Where `n` children sit across a stage `width` wide: each one's middle and width. */
export function childSpots(width: number, n: number): { x: number; w: number }[] {
  if (n <= 0) return [];
  const usable = Math.min(width - 2 * CHILDREN.edge, 380);
  const w = Math.min(CHILDREN.maxW, (usable - CHILDREN.gap * (n - 1)) / n);
  const span = w * n + CHILDREN.gap * (n - 1);
  const first = width / 2 - span / 2 + w / 2;
  return Array.from({ length: n }, (_, i) => ({ x: first + i * (w + CHILDREN.gap), w }));
}

/** Where a child's middle (`x`) is seen when the tree is turned by `yaw` radians about `cx`: it sits CHILDREN.front in front. */
export function childShift(x: number, cx: number, yaw: number): number {
  return cx + (x - cx) * Math.cos(yaw) + CHILDREN.front * Math.sin(yaw);
}

/** The signed shortest turn from a to b. */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export interface StageLayout {
  radius: number;
  trunk: number;
  /** Where the bottom of the subject box is (the top of the trunk), at rest. */
  rootY: number;
  /** View settings, with `top` chosen so the box sits at the top of the stage. */
  view: View3D;
  /** How tall the stage must be to hold the front cards, with `below` points under them. */
  height: number;
}

/** Sizes the stage: the subject box (`boxH` tall) at the top, the trunk, and the ring, with `below` points underneath. */
export function stageLayout(width: number, boxH: number, padTop: number, below: number, cardW = RING.cardW, cardH = RING.cardH): StageLayout {
  const radius = ringRadius(width, cardW);
  const trunk = trunkLength(radius, cardH);
  const base: View3D = { cx: width / 2, top: 0, distance: RING.distance, pivotY: trunk, reach: radius };
  const root = project(rotate({ x: 0, y: 0, z: 0 }, 0, RING.pitch, trunk), base);
  const top = padTop + boxH - root.y;
  const view = { ...base, top };
  const front = project(rotate(ringPoint(0, radius, trunk), 0, RING.pitch, trunk), view);
  const height = Math.ceil(front.y + (cardH / 2) * Math.min(RING.maxScale, front.scale) + below);
  return { radius, trunk, rootY: padTop + boxH, view, height };
}
