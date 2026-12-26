/**
 * Where things are in the picture on a Smells Fishy's post, and how big, whatever the picture's own size
 * (docs/troolies.md). No React Native imports, so it is unit-tested.
 */
import { emojiIn } from "./fishy";
import { lineWidth } from "./layout";
import type { Drawn } from "./types";

/** The largest an emoji is drawn: past this the iPhone's own get soft (points). */
const EMOJI = 96;
/** Small print is small, and still to be read (points). */
const PRINT = { least: 9.5, most: 12 };
/** How far from the picture's edge things stay. */
const EDGE = 3;

export interface Box {
  w: number;
  h: number;
  /** How big its letters are, or the thing itself. */
  letter: number;
}

/** The size everything in a picture goes by: its height, unless it's tall for its width. */
export const unitOf = (w: number, h: number) => Math.min(h, w * 0.5);

/** How big a thing is, in points: the room it takes, and where a tap on it counts. */
export function boxOf(d: Drawn, unit: number): Box {
  const h = d.size * unit;
  if (d.as === "print") {
    const letter = Math.max(PRINT.least, Math.min(PRINT.most, h * 0.8));
    return { w: lineWidth(d.text) * letter + 12, h: letter * 1.55, letter };
  }
  if (d.as === "sign" || d.as === "melt" || d.as === "board" || d.as === "ticket") {
    const letter = Math.max(11.5, h * 0.62);
    const side = d.as === "ticket" ? letter * 2.6 : d.as === "board" ? letter * 1.6 : letter * 1.1;
    return { w: (lineWidth(d.text) + (d.as === "melt" ? 0.14 * d.text.length : 0)) * letter + side, h: letter * (d.as === "ticket" ? 2.3 : d.as === "board" ? 2.4 : 1.75), letter };
  }
  if (d.as === "shadow") return { w: h * (d.wide ?? 4), h, letter: h };
  if (d.as === "trampoline") return { w: h * 3.3, h, letter: h };
  if (d.as === "hand") return { w: h * 0.86, h, letter: h };
  if (d.as) return { w: d.as === "ghost" ? Math.min(EMOJI, h) * 1.5 : h, h: d.as === "ghost" ? Math.min(EMOJI, h) : h, letter: h };
  const size = Math.min(EMOJI, h);
  const many = emojiIn(d.text).length;
  return { w: size * (1 + (many - 1) * 0.74) * (d.wide ?? 1), h: size, letter: size };
}

/** Where its box is, in a picture of `w` by `h`: never cut off at the edge (the words on a sign have to be read, and a tap has to land), and placed by its foot, so it stands on the same ground in a flat picture and in a tall one, where it's smaller for its height. */
export function spotOf(d: Drawn, box: Box, w: number, h: number): { left: number; top: number } {
  const left = d.x * w - box.w / 2;
  return {
    left: d.as === "shadow" ? left : Math.max(EDGE, Math.min(w - box.w - EDGE, left)),
    top: Math.max(EDGE, Math.min(h - box.h - (d.as === "trampoline" ? 0 : EDGE), (d.y + d.size / 2) * h - box.h)),
  };
}
