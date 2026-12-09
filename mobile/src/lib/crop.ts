/**
 * The crop box's arithmetic (pure, so it's unit-tested). A box is the part of the picture to keep, as
 * fractions (0–1) of the picture's width and height, upright as it shows; the server cuts it
 * (src/server/crop.ts). Dragging a corner moves two sides, an edge one side, and inside the box
 * moves the whole box, never past the picture's edges or smaller than `min`.
 */

export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WHOLE: CropBox = { x: 0, y: 0, w: 1, h: 1 };

/** What a drag takes hold of: the box itself, a side (n, s, e, w) or a corner. */
export type CropPart = "move" | "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where a picture of this size shows, as large as it fits in the area, centered. */
export function fitRect(imageW: number, imageH: number, areaW: number, areaH: number): Rect {
  if (imageW <= 0 || imageH <= 0 || areaW <= 0 || areaH <= 0) return { left: 0, top: 0, width: 0, height: 0 };
  const k = Math.min(areaW / imageW, areaH / imageH);
  const width = imageW * k;
  const height = imageH * k;
  return { left: (areaW - width) / 2, top: (areaH - height) / 2, width, height };
}

/** The box on screen, in points, inside the picture's rect. */
export function boxRect(box: CropBox, pic: Rect): Rect {
  return { left: pic.left + box.x * pic.width, top: pic.top + box.y * pic.height, width: box.w * pic.width, height: box.h * pic.height };
}

/**
 * What a touch at (x, y) takes hold of: a corner within `reach` points of it first, then a side,
 * then the inside of the box; null outside it all.
 */
export function partAt(r: Rect, x: number, y: number, reach: number): CropPart | null {
  const right = r.left + r.width;
  const bottom = r.top + r.height;
  const nearL = Math.abs(x - r.left) <= reach;
  const nearR = Math.abs(x - right) <= reach;
  const nearT = Math.abs(y - r.top) <= reach;
  const nearB = Math.abs(y - bottom) <= reach;
  const withinX = x >= r.left - reach && x <= right + reach;
  const withinY = y >= r.top - reach && y <= bottom + reach;
  if (!withinX || !withinY) return null;
  // On a small box the corners' reach overlaps: take the nearer side.
  const pickX = nearL && nearR ? (Math.abs(x - r.left) <= Math.abs(x - right) ? "w" : "e") : nearL ? "w" : nearR ? "e" : "";
  const pickY = nearT && nearB ? (Math.abs(y - r.top) <= Math.abs(y - bottom) ? "n" : "s") : nearT ? "n" : nearB ? "s" : "";
  if (pickX && pickY) return `${pickY}${pickX}` as CropPart;
  if (pickY && x > r.left && x < right) return pickY as CropPart;
  if (pickX && y > r.top && y < bottom) return pickX as CropPart;
  if (x > r.left && x < right && y > r.top && y < bottom) return "move";
  return null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The box after dragging `part` by (dx, dy), in fractions of the picture, from where it was when the
 * drag began. `min` is the smallest the box may get (fractions too).
 */
export function dragBox(start: CropBox, part: CropPart, dx: number, dy: number, min: { w: number; h: number }): CropBox {
  if (part === "move") {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
  }
  let { x, y, w, h } = start;
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  if (part.includes("w")) {
    x = clamp(start.x + dx, 0, right - min.w);
    w = right - x;
  }
  if (part.includes("e")) w = clamp(start.w + dx, min.w, 1 - start.x);
  if (part.includes("n")) {
    y = clamp(start.y + dy, 0, bottom - min.h);
    h = bottom - y;
  }
  if (part.includes("s")) h = clamp(start.h + dy, min.h, 1 - start.y);
  return { x, y, w, h };
}

/** A box that keeps (nearly) all of the picture: it's sent with no crop. */
export function isWhole(b: CropBox): boolean {
  return b.x <= 0.002 && b.y <= 0.002 && b.w >= 0.996 && b.h >= 0.996;
}

/** The boxes to send with the pictures, one per picture (null for whole ones), or none when nothing is cropped. */
export function cropsToSend(boxes: (CropBox | undefined)[]): (CropBox | null)[] | undefined {
  const out = boxes.map((b) => (b && !isWhole(b) ? round(b) : null));
  return out.some(Boolean) ? out : undefined;
}

function round(b: CropBox): CropBox {
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return { x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) };
}
