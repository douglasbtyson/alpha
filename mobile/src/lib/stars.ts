/**
 * The starry sky behind the 3D tree. No React Native imports, so it is unit-tested.
 *
 * Stars are placed by a fixed pseudo-random sequence, so the sky looks the same every time and
 * doesn't jump when the screen redraws. Positions are fractions of the sky's width and height.
 *
 * The sky turns with the tree, as if the whole universe turned around its trunk: when the ring
 * swings a branch to the front, or you drag the tree, the stars behind it sweep the other way (as
 * the far side of anything turning does), and tipping the tree moves them up or down. Bright stars
 * are nearer and move faster than faint ones, which gives the sky depth. The stars are drawn in
 * three layers, each shifted as a whole (`skyShift`), so a turn costs nothing to draw.
 */

export interface Star {
  /** Where it is, 0–1 across and down. */
  x: number;
  y: number;
  /** Its diameter in points. */
  size: number;
  /** How bright it is (0–1). */
  alpha: number;
  /** Which twinkle group it belongs to (0–2): each group fades in and out at its own pace. */
  group: number;
  /** The brightest few have a soft glow. */
  glow: boolean;
  /** How near it is (0 far, 1, 2 near): nearer stars move faster when the sky turns. */
  layer: number;
}

/** A small, fast pseudo-random sequence (mulberry32): the same seed always gives the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SKY = {
  /** About this many stars for every 10,000 square points of sky. */
  density: 3.6,
  /** Never more than this many, so drawing stays cheap. */
  max: 220,
  groups: 3,
  /** How fast each layer of stars moves when the sky turns, far to near. */
  layerSpeed: [0.55, 1, 1.6],
  /** How far the middle layer moves for each radian the tree turns, in screen widths. */
  turn: 0.5,
  /** The sky reaches this far (in screen widths) above and below the screen, so tipping never shows its edge. */
  margin: 0.3,
  /**
   * On My HQ, how far each layer of stars drifts for each point the list scrolls, far to near: much
   * slower than the list, so the stars look far behind it, the near ones a little faster.
   */
  scroll: [0.05, 0.1, 0.18],
};

/** Which layer a star of brightness `b` (0–1) is in: the brighter, the nearer. */
function layerOf(b: number): number {
  return b < 0.2 ? 0 : b < 0.55 ? 1 : 2;
}

/** The stars for a sky `width` × `height` points. Most are faint and small; a few are bright. */
export function makeStars(width: number, height: number, seed = 7): Star[] {
  const rand = seeded(seed);
  const count = Math.min(SKY.max, Math.round(((width * height) / 10000) * SKY.density));
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    // Squaring skews toward small, faint stars, as in a real night sky.
    const b = rand() ** 2;
    stars.push({
      x: rand(),
      y: rand(),
      size: 0.9 + b * 1.9,
      alpha: 0.3 + b * 0.65,
      group: Math.floor(rand() * SKY.groups),
      glow: b > 0.7,
      layer: layerOf(b),
    });
  }
  return stars;
}

/**
 * Where a layer of stars is drawn when the tree has turned `turn` radians (its ring and any drag or
 * sway: positive brings the front of the tree rightward) and tipped `tip` radians (positive brings
 * the front down). The stars behind the tree move the other way. Across, the sky repeats every
 * screen width, so `x` is in [-width, 0) and the layer is drawn twice, side by side; up and down it
 * stops at the sky's margin.
 */
export function skyShift(turn: number, tip: number, width: number, layer: number): { x: number; y: number } {
  const k = SKY.turn * width * (SKY.layerSpeed[layer] ?? 1);
  const across = width > 0 ? ((((-turn * k) % width) + width) % width) - width : 0;
  const margin = SKY.margin * width;
  const down = Math.max(-margin, Math.min(margin, -tip * k));
  // (|| 0 turns -0 into 0.)
  return { x: across === -width ? 0 : across || 0, y: down || 0 };
}

/** Tells the starry sky how the tree is turned, every frame it moves. */
export interface Sky {
  set(turn: number, tip: number): void;
  /** Hears every change (and the latest one straight away). Returns a function that stops listening. */
  subscribe(listener: (turn: number, tip: number) => void): () => void;
}

function makeSky(pass?: Sky): Sky {
  let turn = 0;
  let tip = 0;
  const listeners = new Set<(turn: number, tip: number) => void>();
  return {
    set(t, p) {
      if (t === turn && p === tip) return;
      turn = t;
      tip = p;
      for (const l of listeners) l(turn, tip);
      pass?.set(t, p);
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(turn, tip);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * How the tree on screen is turned, whichever screen it's on: the spheres and the cube at the top of
 * every page, and the stars behind them, follow it, so they turn with the same sky as the tree
 * (the owner asked in December 2026 for the navigation spheres to exist within the 3D environment).
 */
export const worldSky: Sky = makeSky();

/** A screen's own sky. What it's told is passed on to `worldSky`. */
export function createSky(): Sky {
  return makeSky(worldSky);
}

/**
 * How far the things floating at the top of the page (the spheres, the cube) move, in points, with
 * the tree turned `turn` and tipped `tip`: a little, with the front of the tree, as near things do,
 * while the stars behind sweep the other way.
 */
export function floatShift(turn: number, tip: number): { x: number; y: number } {
  const hold = (v: number, most: number) => Math.max(-most, Math.min(most, v)) || 0;
  return { x: hold(turn * 22, 14), y: hold(tip * 14, 6) };
}

/**
 * How far up a layer of My HQ's stars is drawn once the list has scrolled `y` points: a small share
 * of the scroll (`SKY.scroll`), wrapping round every `tileH` (the layer is drawn twice, one above
 * the other), so it's in (-tileH, 0]. Pulling down past the top moves the stars down a little.
 */
export function scrollShift(y: number, tileH: number, layer: number): number {
  if (tileH <= 0) return 0;
  const moved = y * (SKY.scroll[layer] ?? SKY.scroll[1]!);
  return -(((moved % tileH) + tileH) % tileH) || 0;
}
