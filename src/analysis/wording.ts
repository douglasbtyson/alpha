/**
 * Report wording the app should never show: people send troonooz screenshots from their phone, but
 * what matters is what the screenshot shows, so a report never calls the material "an iPhone
 * screenshot". The prompt asks for this; these clean up anything that slips through.
 */

const SHOT = String.raw`(?:screen\s?shot|screen\s?grab|screen\s?capture|screen\s?recording)s?`;
const DEVICE = String.raw`(?:apple\s+)?(?:iphone|ipad|ios|android|phone|mobile|smartphone|cell\s?phone)`;
const JOINER = String.raw`(?:\s+(?:of|showing|from|with|taken\s+(?:of|on)))?\s*[:\-–—]?\s*`;

/** "iPhone screenshot of an Instagram reel" → "Instagram reel". Keeps everything else as written. */
export function withoutDevice(s: string): string {
  let t = s.trim().replace(/\s+/g, " ");
  t = t.replace(new RegExp(String.raw`\b(?:an?\s+|the\s+)?${DEVICE}\s+${SHOT}${JOINER}`, "gi"), "");
  t = t.replace(new RegExp(String.raw`^(?:an?\s+|the\s+)?${SHOT}${JOINER}`, "i"), "");
  t = t.replace(new RegExp(String.raw`\s*\(?\b(?:on|from|via)\s+(?:an?\s+)?${DEVICE}\)?\s*$`, "i"), "");
  t = t.replace(new RegExp(String.raw`\s*\(?\b${SHOT}\)?\s*$`, "i"), "");
  t = t.replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s{2,}/g, " ");
  t = t.replace(/^(?:an?|the)\s+/i, "").replace(/^[\s:,\-–—]+|[\s:,\-–—]+$/g, "");
  return t ? `${t[0]!.toUpperCase()}${t.slice(1)}` : "";
}

/** A platform name, or "" when it is really the device or the word "screenshot". */
export function cleanPlatform(p: string): string {
  return /screen\s?shot|iphone|ipad|\bios\b|android|\bphone\b/i.test(p) ? "" : p.trim();
}

/**
 * For a sentence (the description): only a leading "iPhone screenshot of …" is taken out, since
 * later mentions may be part of what the material shows ("a post sharing a screenshot of a tweet").
 */
export function withoutDeviceLead(s: string): string {
  const t = s.trim();
  const re = new RegExp(String.raw`^(?:(?:this\s+is\s+)?(?:an?\s+|the\s+)?(?:${DEVICE}\s+)?${SHOT}${JOINER})`, "i");
  const m = re.exec(t);
  if (!m || !m[0]) return t;
  const rest = t.slice(m[0].length).replace(/^(?:an?|the)\s+/i, "");
  return rest ? `${rest[0]!.toUpperCase()}${rest.slice(1)}` : t;
}
