/**
 * The starry sky behind the 3D tree. No React Native imports, so it is unit-tested.
 *
 * Stars are placed by a fixed pseudo-random sequence, so the sky looks the same every time and
 * doesn't jump when the screen redraws. Positions are fractions of the sky's width and height.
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
  max: 160,
  groups: 3,
};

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
    });
  }
  return stars;
}
