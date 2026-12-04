/**
 * The 3D evidence tree's geometry: the checked post at the top of a trunk, a branch for each part
 * of the check spiralling down and around the trunk, and each branch's findings hanging straight
 * down from it. The tree turns about its trunk; drawing it is ordinary 2D views placed by these
 * projections (no WebGL, and no native 3D transforms, which can stop nearby text being drawn on iOS).
 *
 * World units are points at the trunk's depth, with y pointing down the screen.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Node3DKind = "root" | "joint" | "branch" | "leaf" | "more";

export interface Node3D {
  id: string;
  kind: Node3DKind;
  /** The branch this node belongs to (null for the root and the trunk). */
  branch: string | null;
  pos: Vec3;
  /** Where the branch sits round the trunk, in radians (branches and their findings). */
  angle?: number;
  /** For "more": how many findings aren't drawn. */
  hidden?: number;
}

export interface Edge3D {
  from: string;
  to: string;
  kind: "trunk" | "branch" | "hang";
  branch: string | null;
}

export interface Scene3D {
  nodes: Node3D[];
  edges: Edge3D[];
  /** The lowest y in the scene. */
  bottom: number;
}

export const GEOMETRY = {
  /** How far branches reach out from the trunk. */
  radius: 112,
  /** Trunk length above the first branch. */
  firstDrop: 74,
  /** Trunk length between branches. */
  step: 58,
  /** Branches rise a little as they reach out. */
  lift: 12,
  /** Gap between findings hanging under a branch. */
  leafStep: 17,
  /** Findings drawn under each branch; the rest show as "+N". */
  leafMax: 3,
};

/** About 137.5°: successive branches land on alternate sides, so neighbours don't overlap. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function layoutTree3D(branches: { id: string; leaves: number }[], g = GEOMETRY): Scene3D {
  const nodes: Node3D[] = [{ id: "root", kind: "root", branch: null, pos: { x: 0, y: 0, z: 0 } }];
  const edges: Edge3D[] = [];
  let bottom = 0;
  let previous = "root";
  branches.forEach((b, i) => {
    const angle = i * GOLDEN_ANGLE;
    const joint = `joint-${b.id}`;
    const jy = g.firstDrop + i * g.step;
    nodes.push({ id: joint, kind: "joint", branch: null, pos: { x: 0, y: jy, z: 0 } });
    edges.push({ from: previous, to: joint, kind: "trunk", branch: null });
    previous = joint;
    const by = jy - g.lift;
    const at = (r: number, y: number): Vec3 => ({ x: r * Math.sin(angle), y, z: r * Math.cos(angle) });
    const id = `branch-${b.id}`;
    nodes.push({ id, kind: "branch", branch: b.id, pos: at(g.radius, by), angle });
    edges.push({ from: joint, to: id, kind: "branch", branch: b.id });
    bottom = Math.max(bottom, jy, by);
    let above = id;
    const shown = Math.min(b.leaves, g.leafMax);
    for (let j = 0; j < shown; j++) {
      const leaf = `leaf-${b.id}-${j}`;
      // Each finding hangs a little further out than the one above, like a drooping twig.
      const y = by + (j + 1) * g.leafStep;
      nodes.push({ id: leaf, kind: "leaf", branch: b.id, pos: at(g.radius * (1 + 0.05 * (j + 1)), y), angle });
      edges.push({ from: above, to: leaf, kind: "hang", branch: b.id });
      above = leaf;
      bottom = Math.max(bottom, y);
    }
    if (b.leaves > shown) {
      const y = by + (shown + 1) * g.leafStep;
      nodes.push({ id: `more-${b.id}`, kind: "more", branch: b.id, pos: at(g.radius * (1 + 0.05 * (shown + 1)), y), angle, hidden: b.leaves - shown });
      bottom = Math.max(bottom, y);
    }
  });
  return { nodes, edges, bottom };
}

/** Turns a point about the trunk (yaw), then tips the tree towards you about a level through `pivotY` (pitch). */
export function rotate(p: Vec3, yaw: number, pitch: number, pivotY: number): Vec3 {
  const x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
  const z1 = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
  const dy = p.y - pivotY;
  return { x, y: pivotY + dy * Math.cos(pitch) + z1 * Math.sin(pitch), z: -dy * Math.sin(pitch) + z1 * Math.cos(pitch) };
}

export interface View3D {
  /** Screen x of the trunk. */
  cx: number;
  /** Screen y of the root. */
  top: number;
  /** Shrinks the whole tree to fit the stage. */
  fit: number;
  /** Camera distance: smaller is stronger perspective. */
  distance: number;
  /** The y the tree tips about (its middle). */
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
    x: v.cx + p.x * scale * v.fit,
    y: v.top + (v.pivotY + (p.y - v.pivotY) * scale) * v.fit,
    scale,
    depth: Math.max(0, Math.min(1, (p.z + v.reach) / (2 * v.reach))),
  };
}

/** The turn that brings a branch round to the front, just right of the trunk so its label has room. */
export function faceYaw(angle: number, offset = 0.55): number {
  return offset - angle;
}

/** The signed shortest turn from a to b. */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
