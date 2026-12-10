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

const SPREAD: Record<string, string> = { went: "spread widely", gone: "spread widely", go: "spread widely", goes: "spreads widely", going: "spreading widely" };
const sameCase = (from: string, to: string) => (/^[A-Z]/.test(from) ? `${to[0]!.toUpperCase()}${to.slice(1)}` : to);

/**
 * "Viral" says little and is overused, so reports use it rarely (the owner asked for this in December
 * 2026). The prompt asks for plain words about how far something spread; this softens what slips
 * through: "went viral" → "spread widely", "a viral video" → "a widely shared video".
 */
export function lessViral(s: string): string {
  return s
    .replace(/\b(went|gone|go|goes|going)\s+viral\b/gi, (m, verb: string) => sameCase(m, SPREAD[verb.toLowerCase()]!))
    .replace(/\bvirally\b/gi, (m) => sameCase(m, "widely"))
    .replace(/\bviral\b/gi, (m) => sameCase(m, "widely shared"));
}

/** A title never says "viral": "Viral Shark Photo on I-95" → "Shark Photo on I-95". */
export function titleWithoutViral(s: string): string {
  const t = s
    // "Goes Viral" → "Spreads Widely" (in Title Case when the title is).
    .replace(/\b(went|gone|go|goes|going)\s+viral\b/gi, (m, verb: string) => {
      const to = SPREAD[verb.toLowerCase()]!;
      return /^[A-Z]/.test(m) ? to.replace(/\b\w/g, (ch) => ch.toUpperCase()) : to;
    })
    .replace(/\bviral\s+/gi, "")
    .replace(/\s+viral\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return t ? `${t[0]!.toUpperCase()}${t.slice(1)}` : t;
}

/** Words that say the material is an ad: at least one of these, and nothing more than the words below. */
const AD_WORDS = new Set(
  "ad ads advert adverts advertisement advertisements advertising advertised advertiser sponsor sponsors sponsored sponsorship paid promotion promotions promotional promoted promo promos boosted commercial marketing partnership".split(
    " ",
  ),
);

/** How one can tell it's an ad, where it was, and filler: on their own, they add nothing to "it's an ad". */
const AD_FILLER = new Set(
  (
    "label labels labeled labelled tag tags tagged marked marker badge notice banner button buttons link cta call action shop now learn more buy " +
    "says reads shows show showing shown indicates indicate indicating means confirms visible displayed displays appears appear " +
    "under above below beside next top bottom corner name account handle profile page layout format design interface ui " +
    "a an the this that it it's its is are was as by for of with on in from and or just only clearly typical standard normal ordinary regular " +
    "post posts content reel reels video story stories placement brand brand's sales pitch " +
    "instagram facebook meta tiktok x twitter youtube google pinterest snapchat reddit linkedin"
  ).split(" "),
);

/**
 * Whether a line only says the material is an ad, or how one can tell ("Sponsored post", "Marked
 * Sponsored with a Shop Now button", "Paid promotion"). Being an ad isn't held against anything and
 * isn't dug into (the owner asked for this in December 2026), so such lines are left out of flags,
 * key issues, findings and verdict points. A line that says anything more ("Undisclosed paid
 * promotion", "Ads from a week-old page") is kept.
 */
export function onlyAboutBeingAnAd(...parts: string[]): boolean {
  const words = parts
    .join(" ")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .match(/[a-z0-9']+/g);
  if (!words?.length) return false;
  let ad = false;
  for (const raw of words) {
    const w = raw.replace(/^'+|'+$/g, "").replace(/'s$/, "");
    if (!w) continue;
    if (AD_WORDS.has(w)) ad = true;
    else if (!AD_FILLER.has(w)) return false;
  }
  return ad;
}
