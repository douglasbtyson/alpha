/**
 * Pure helpers for content arriving from outside the app: links the system opens (the Back Tap
 * shortcut, the Share sheet) and what was shared. No React Native imports, so they are unit-tested.
 */
import type { CheckMode } from "./api";

/** The Back Tap shortcut opens this after copying the screenshot to the clipboard. */
export const SCAN_URL = "troonooz://scan";

/**
 * Where the router should go for a link the system opened. The Share extension opens
 * troonooz://dataUrl=<key>#media, which isn't a screen, so it goes to the share screen; the
 * share library reads the shared item itself.
 */
export function systemPathFor(path: string): string {
  if (path.includes("dataUrl=")) return "/share";
  return path;
}

export function modeParam(value: string | string[] | undefined, fallback: CheckMode): CheckMode {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "quick" || v === "thorough" ? v : fallback;
}

export interface SharedFile {
  path: string;
  mimeType?: string | null;
  fileName?: string | null;
}

export interface SharedContent {
  text?: string | null;
  webUrl?: string | null;
  files?: SharedFile[] | null;
  meta?: { title?: string | null } | null;
}

export interface CheckInput {
  images: { uri: string; name: string; type: string }[];
  urls: string[];
  text: string;
}

const MAX_IMAGES = 4;

/** Turns whatever was shared into a check: images, a link, and any text. Null when there's nothing troonooz can check. */
export function checkInputFromShare(share: SharedContent | null | undefined): CheckInput | null {
  if (!share) return null;
  const images = (share.files ?? [])
    .filter((f) => f.path && (f.mimeType ?? "").toLowerCase().startsWith("image/"))
    .slice(0, MAX_IMAGES)
    .map((f, i) => {
      const type = (f.mimeType ?? "image/jpeg").toLowerCase();
      const ext = type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
      return { uri: f.path, name: f.fileName?.trim() || `shared-${i + 1}.${ext}`, type };
    });
  const url = share.webUrl?.trim() ?? "";
  const urls = /^https?:\/\//i.test(url) ? [url] : [];
  let text = share.text?.trim() ?? "";
  // When the shared text is just the link, the link says it all.
  if (text && urls.length && text === url) text = "";
  const title = share.meta?.title?.trim();
  if (title && urls.length && !text.includes(title)) text = text ? `${text}\n\nPage title: ${title}` : `Page title: ${title}`;
  if (!images.length && !urls.length && !text) return null;
  return { images, urls, text };
}
