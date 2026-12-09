/**
 * Cropping before a scoop (the owner asked for it in December 2026): with "Crop photos before
 * troonooz submission" on in the iPhone app's Settings, each screenshot or photo opens on Home first
 * and the person drags a box around the part they want scooped. The app sends each picture whole
 * with its box (`crops` on /api/analyze, one per picture in order, as fractions of the picture as it
 * shows, upright), and this cuts it before anything else sees it: the scoop, its thumbnail, the
 * original kept for "open full size", and the matching of pictures scooped before.
 */
import sharp from "sharp";

/** The part to keep, as fractions (0–1) of the upright picture's width and height. */
export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A box smaller than this (of the picture's width or height) is taken as a mistake and ignored. */
const MIN_SIDE = 0.02;

/** Reads the `crops` field: a JSON array with a box (or null) for each picture, in order. Anything unreadable is no crop. */
export function parseCrops(raw: unknown): (CropBox | null)[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return [];
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.slice(0, 64).map(toBox);
}

function toBox(v: unknown): CropBox | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const n = (k: string) => (typeof o[k] === "number" && Number.isFinite(o[k]) ? (o[k] as number) : NaN);
  let [x, y, w, h] = [n("x"), n("y"), n("w"), n("h")];
  if ([x, y, w, h].some(Number.isNaN)) return null;
  x = Math.min(1, Math.max(0, x));
  y = Math.min(1, Math.max(0, y));
  w = Math.min(1 - x, w);
  h = Math.min(1 - y, h);
  if (w < MIN_SIDE || h < MIN_SIDE) return null;
  return isWhole({ x, y, w, h }) ? null : { x, y, w, h };
}

/** A box that keeps (nearly) all of the picture: nothing to cut. */
export function isWhole(b: CropBox): boolean {
  return b.x <= 0.002 && b.y <= 0.002 && b.w >= 0.996 && b.h >= 0.996;
}

/**
 * Cuts the box out of a picture, turned upright first (as the phone showed it), in the picture's own
 * format (PNG stays PNG, so text stays sharp; other formats become a high-quality JPEG). Null when
 * it isn't a picture sharp can read: the picture is then scooped whole.
 */
export async function cropImage(buffer: Buffer, box: CropBox): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    const meta = await sharp(buffer, { failOn: "none" }).metadata();
    if (!meta.width || !meta.height) return null;
    // Orientations 5-8 turn the picture a quarter, which swaps its width and height.
    const turned = (meta.orientation ?? 1) >= 5;
    const W = turned ? meta.height : meta.width;
    const H = turned ? meta.width : meta.height;
    const left = Math.min(W - 1, Math.round(box.x * W));
    const top = Math.min(H - 1, Math.round(box.y * H));
    const width = Math.max(1, Math.min(W - left, Math.round(box.w * W)));
    const height = Math.max(1, Math.min(H - top, Math.round(box.h * H)));
    const cut = sharp(buffer, { failOn: "none" }).rotate().extract({ left, top, width, height });
    if (meta.format === "png") return { buffer: await cut.png().toBuffer(), mimeType: "image/png" };
    return { buffer: await cut.jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer(), mimeType: "image/jpeg" };
  } catch {
    return null;
  }
}

/** Crops each uploaded picture that has a box; returns the pictures and how many were cut. */
export async function applyCrops<F extends { name: string; mimeType: string; buffer: Buffer }>(files: F[], crops: (CropBox | null)[]): Promise<{ files: F[]; cropped: number }> {
  let cropped = 0;
  const out = await Promise.all(
    files.map(async (f, i) => {
      const box = crops[i];
      if (!box || !f.mimeType.startsWith("image/")) return f;
      const cut = await cropImage(f.buffer, box);
      if (!cut) return f;
      cropped++;
      // Named for what it is now ("photo.heic" cut to a JPEG is "photo.jpg").
      const ext = cut.mimeType === "image/png" ? ".png" : ".jpg";
      const name = /\.(jpe?g|png)$/i.test(f.name) && (ext === ".png") === /\.png$/i.test(f.name) ? f.name : f.name.replace(/\.[a-z0-9]+$/i, "") + ext;
      return { ...f, buffer: cut.buffer, mimeType: cut.mimeType, name };
    }),
  );
  return { files: out, cropped };
}
