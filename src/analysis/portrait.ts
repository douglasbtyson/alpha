/**
 * A scoop's portrait: the upright picture at the top left of its screen (the owner asked for it in
 * December 2026), showing the main subject of the post or product rather than the whole phone
 * screen. In order of preference:
 *
 *  1. the picture the product's or post's own page names for itself (its og:image, read as for
 *     Similar Products' thumbnails: thumbs.ts), cropped upright;
 *  2. the screenshot, cropped to the part Claude's report says shows the subject (`portrait` in the
 *     report: a box in percent of the picture), leaving out the phone's status bar, the app's
 *     buttons and anything else around it;
 *  3. the screenshot with its top and bottom bars trimmed, cropped upright around its busiest part.
 *
 * While a scoop is in progress, My HQ shows the screenshot's portrait: 3 at first, 2 as soon as the
 * report has said where the subject is. troonooz makes no pictures of its own: Claude doesn't draw
 * them, so an AI-generated portrait would need another service.
 */
import sharp, { type Sharp } from "sharp";
import { publicHttps, type FetchLike } from "./thumbs.js";

/** The portrait's size (3:4, upright), sharp enough for the top of a scoop's screen and a third of My HQ. */
export const PORTRAIT = { width: 480, height: 640, quality: 80 };
/** Of a phone screenshot with no box to go by: how much of its top (status bar, the app's title bar) and bottom (tab bar, home bar) is left out. */
const TRIM = { top: 0.09, bottom: 0.1 };
/** A box narrower or shorter than this much of the picture is too small to be the subject. */
const MIN_BOX = 8;
const PICTURE_TIMEOUT_MS = 6000;
const PICTURE_MAX_BYTES = 8 * 1024 * 1024;

/** Where the subject is in the picture, in percent of its width and height (0–100). */
export interface PortraitBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A box as Claude gave it, tidied (inside the picture, not tiny), or null when it can't be used. */
export function boxFrom(raw: unknown): PortraitBox | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number.NaN);
  let [x, y, w, h] = [n(r.x), n(r.y), n(r.w), n(r.h)];
  if ([x, y, w, h].some(Number.isNaN)) return null;
  x = Math.max(0, Math.min(100, x));
  y = Math.max(0, Math.min(100, y));
  w = Math.min(w, 100 - x);
  h = Math.min(h, 100 - y);
  if (w < MIN_BOX || h < MIN_BOX) return null;
  const round = (v: number) => Math.round(v * 10) / 10;
  return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

/** The box from a report still being written, once its `"portrait": {...}` has closed. */
export function boxFromDraft(buf: string): PortraitBox | null {
  const m = /"portrait"\s*:\s*(\{[^{}]*\})/.exec(buf);
  if (!m) return null;
  try {
    return boxFrom(JSON.parse(m[1]!));
  } catch {
    return null;
  }
}

/**
 * The upright (3:4) region of a `width` by `height` picture that shows the box: the box itself,
 * widened or made taller around its middle until it's upright, kept inside the picture (so a box
 * near an edge slides in rather than shrinking).
 */
export function uprightRegion(width: number, height: number, box: PortraitBox): { left: number; top: number; width: number; height: number } {
  const ratio = PORTRAIT.width / PORTRAIT.height;
  let w = (box.w / 100) * width;
  let h = (box.h / 100) * height;
  const cx = (box.x / 100) * width + w / 2;
  const cy = (box.y / 100) * height + h / 2;
  if (w / h > ratio) h = w / ratio;
  else w = h * ratio;
  // Too big for the picture: as much as fits, still upright.
  const fit = Math.min(1, width / w, height / h);
  w *= fit;
  h *= fit;
  const left = Math.max(0, Math.min(width - w, cx - w / 2));
  const top = Math.max(0, Math.min(height - h, cy - h / 2));
  return { left: Math.floor(left), top: Math.floor(top), width: Math.max(1, Math.floor(w)), height: Math.max(1, Math.floor(h)) };
}

/**
 * The screenshot's portrait, as a JPEG: the part the box names, made upright; with no box, the
 * picture without a phone screen's top and bottom bars, cropped upright around its busiest part.
 */
export async function screenshotPortrait(buf: Buffer, box: PortraitBox | null): Promise<Buffer> {
  // EXIF orientation applied first, so the box is in the picture as it's seen.
  const upright = await sharp(buf, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const out = (s: Sharp) => s.flatten({ background: "#ffffff" }).jpeg({ quality: PORTRAIT.quality, mozjpeg: true }).toBuffer();
  if (box) {
    return out(sharp(upright.data, { failOn: "none" }).extract(uprightRegion(width, height, box)).resize(PORTRAIT.width, PORTRAIT.height, { fit: "cover" }));
  }
  // Only a tall picture (a phone screenshot) has bars to leave out.
  const tall = height > width * 1.5;
  const top = tall ? Math.round(height * TRIM.top) : 0;
  const keep = tall ? Math.round(height * (1 - TRIM.top - TRIM.bottom)) : height;
  return out(
    sharp(upright.data, { failOn: "none" })
      .extract({ left: 0, top, width, height: Math.max(1, keep) })
      .resize(PORTRAIT.width, PORTRAIT.height, { fit: "cover", position: sharp.strategy.attention }),
  );
}

/** A page's own picture (already downloaded), cropped upright around its busiest part. Null when it isn't a picture troonooz can read, or is too small to show. */
export async function picturePortrait(buf: Buffer): Promise<Buffer | null> {
  try {
    const meta = await sharp(buf, { failOn: "none" }).metadata();
    if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200) return null;
    return await sharp(buf, { failOn: "none" })
      .rotate()
      .resize(PORTRAIT.width, PORTRAIT.height, { fit: "cover", position: sharp.strategy.attention })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: PORTRAIT.quality, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * Downloads a picture from a public https address (as thumbs.ts reads pages: redirects by hand,
 * each hop checked, a few seconds at most, a size limit). Null when it can't be had.
 */
export async function fetchPicture(address: string, opts: { fetch?: FetchLike; signal?: AbortSignal } = {}): Promise<Buffer | null> {
  const fetchImpl = opts.fetch ?? (fetch as FetchLike);
  const timeout = AbortSignal.timeout(PICTURE_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  let url = publicHttps(address);
  try {
    for (let hop = 0; url && hop <= 3; hop++) {
      const res = await fetchImpl(url, { redirect: "manual", signal, headers: { "user-agent": "Mozilla/5.0 (compatible; troonooz link preview)", accept: "image/*" } });
      if (res.status >= 300 && res.status < 400) {
        const to = res.headers.get("location");
        await res.body?.cancel().catch(() => {});
        url = to ? publicHttps(new URL(to, url).toString()) : null;
        continue;
      }
      if (!res.ok || !/^image\//i.test(res.headers.get("content-type") ?? "") || !res.body) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > PICTURE_MAX_BYTES) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
      return Buffer.concat(chunks);
    }
  } catch {
    // Too slow, refused, or unreachable: no picture.
  }
  return null;
}
