/**
 * troonooz's glass screens: each block of text on the 3D tree sits on a see-through pane with a
 * little thickness, turned in 3D along with the tree. No React Native imports, so it is unit-tested.
 *
 * iOS can stop drawing text next to views with native 3D transforms (perspective, rotateX, rotateY),
 * so a pane is turned with flat 2D transforms only: a shear and two scales that match how the
 * turned pane looks from the camera. Outlines behind it, stepping back the way the pane's back is,
 * show its thickness, as the back edges of clear glass show through its face.
 */

const DEG = Math.PI / 180;

export const GLASS = {
  /** How thick a pane is, in points. Its edge shows on the side turned away from you. */
  depth: 28,
  /** Panes lean back a little, so their bottom edge shows even when the tree is still (degrees). */
  leanBack: 14,
  /** Panes turn and tip this share of the tree's turn and tip, so they always stay easy to read. */
  follow: 0.6,
  /** The subject's screen at the top turns much less: it stays put, in the middle, while the tree moves under it. */
  subjectFollow: 0.25,
  /** Panes at the sides of the ring face a little outward, like screens mounted around the trunk (degrees). */
  fan: 12,
  /** How many outlines step back through a pane's thickness: close enough together to read as one solid edge. */
  slices: 7,
};

export interface PanePose {
  /** Flat transforms for the pane, about its center: a vertical shear (degrees), then the two scales. */
  skewY: number;
  scaleX: number;
  scaleY: number;
  /** Where the back of the pane is, relative to its face (points). */
  edgeX: number;
  edgeY: number;
}

/**
 * How a pane looks when turned by `yaw` degrees (positive: its right side moves away from you) and
 * tipped by `pitch` degrees (positive: its top comes toward you; negative: it leans back). Seen
 * from far enough away that perspective across one pane doesn't matter.
 */
export function panePose(yaw: number, pitch: number, depth = GLASS.depth): PanePose {
  const y = yaw * DEG;
  const p = pitch * DEG;
  return {
    // The pane's sides stay upright; its top and bottom slope when it is both turned and tipped.
    skewY: Math.atan2(-Math.sin(y) * Math.sin(p), Math.cos(y)) / DEG,
    scaleX: Math.cos(y),
    scaleY: Math.cos(p),
    // The back of the pane is `depth` behind its face, opposite the way the face looks.
    edgeX: -depth * Math.sin(y),
    edgeY: -depth * Math.cos(y) * Math.sin(p),
  };
}

/** How far a pane at `angle` around the ring (radians, 0 straight toward you) faces outward, in degrees. */
export function fanOf(angle: number): number {
  return GLASS.fan * Math.sin(angle);
}

/** "#0f766e" or "#0f7" → [15, 118, 110]; null for any other kind of color. */
function rgb(color: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex = m[1]!.length === 3 ? [...m[1]!].map((d) => d + d).join("") : m[1]!;
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;

/** A color with some transparency: withAlpha("#0f766e", 0.5) → "rgba(15, 118, 110, 0.5)". Other kinds of color come back as they are. */
export function withAlpha(color: string, alpha: number): string {
  const c = rgb(color);
  if (!c) return color;
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${round(Math.max(0, Math.min(1, alpha)), 3)})`;
}

/** The color `t` of the way from `a` to `b` (0 is `a`, 1 is `b`), as "#rrggbb". Returns `a` unless both are "#" colors. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return a;
  const k = Math.max(0, Math.min(1, t));
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A color `k` times as bright (1.5: 50% brighter), each of red, green and blue scaled and kept within
 * range, as "#rrggbb". Other kinds of color come back as they are.
 */
export function brighten(color: string, k: number): string {
  const c = rgb(color);
  if (!c) return color;
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v * k))).toString(16).padStart(2, "0")).join("")}`;
}

/** The parts of the app's theme that glass is made from (see theme.ts). */
export interface GlassTheme {
  isDark: boolean;
  /** The glass itself, before the edge color tints it. */
  tint: string;
  /** How opaque the glass is (0–1). */
  fill: number;
  /** The light reflected across the top of a pane: a gradient for backgroundImage. */
  sheen: string;
  /** The thin highlight along a pane's top edge. */
  rim: string;
  /** The shadow under a pane. */
  shadow: string;
}

export interface GlassLook {
  fill: string;
  border: string;
  /** For a boxShadow style: the colored glow, the shadow underneath, and the top highlight. */
  shadow: string;
  /** The outlines of the pane's thickness, and the faint fill of its back face. */
  edge: string;
  back: string;
  sheen: string;
}

/**
 * The colors of a pane of glass edged in `color`. "strong" is a pane that is open or working now;
 * "dim" is one waiting for something to show.
 */
export function glassLook(color: string, theme: GlassTheme, strength: "normal" | "strong" | "dim" = "normal"): GlassLook {
  const strong = strength === "strong";
  const dim = strength === "dim";
  const glow = (theme.isDark ? 0.42 : 0.26) * (strong ? 1.35 : dim ? 0.35 : 1);
  return {
    fill: withAlpha(mix(theme.tint, color, strong ? 0.18 : 0.1), Math.min(0.96, theme.fill + (strong ? 0.12 : 0))),
    border: withAlpha(color, dim ? 0.4 : strong ? 1 : 0.85),
    shadow: `0px 0px ${strong ? 20 : 13}px ${withAlpha(color, glow)}, 0px 8px 16px ${theme.shadow}, inset 0px 1px 0px ${theme.rim}`,
    edge: withAlpha(mix(color, theme.isDark ? "#000000" : "#ffffff", theme.isDark ? 0.25 : 0.15), dim ? 0.3 : theme.isDark ? 0.55 : 0.5),
    back: withAlpha(color, dim ? 0.05 : 0.12),
    sheen: theme.sheen,
  };
}
