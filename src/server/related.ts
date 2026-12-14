import { domainOf, isPlatformDomain } from "../analysis/domain.js";
import type { AnalysisRecord, RecordSummary } from "./store.js";

/**
 * The two umbrella trees a review belongs to, served by GET /api/reports/:id/related (the iPhone app
 * showed them as its Recent Audits and Similar Audits parents until December 2026; the route stays
 * for older app versions):
 *
 * - Recent Audits: the last 5–10 audits from the past 24 hours, or, when fewer than 5 ran in that
 *   time, the newest 5 however old.
 * - Similar Audits: other audits that share something with this one: the same story or picture, the
 *   same seller or website, the same topic, or the same kind of thing (a post, an ad, a product, a
 *   news story). Strongest first.
 */

export const RECENT = { min: 5, max: 10, hours: 24 };
export const SIMILAR = {
  max: 8,
  /** Show at least this many when there are enough audits of the same kind to fill in with. */
  min: 5,
  /** A score this high means more than being the same kind of thing. */
  strong: 3,
  /** Being the same kind of thing (type, product, news story, platform) adds at most this much. */
  kindCap: 2.5,
};

/** What's compared between audits, kept in memory for every saved report. */
export interface AuditProfile {
  id: string;
  created_at: string;
  demo: boolean;
  subject: string;
  summary: string;
  type: string;
  platform: string;
  /** The seller's name, lowercased and tidied ("" if none). */
  vendor: string;
  vendorName: string;
  /** The product's name, lowercased and tidied ("" if none). */
  product: string;
  hasProduct: boolean;
  hasNews: boolean;
  /** Websites involved (registrable domains, big platforms left out). */
  domains: string[];
  /** Topic words from the title, headline, description, seller and product. */
  words: string[];
}

/** One audit on an umbrella tree. */
export interface RelatedAudit {
  id: string;
  created_at: string;
  subject: string;
  headline: string;
  summary: string;
  rating: string;
  trust_score: number;
  content_type: string;
  platform: string;
  thumbnail_url: string | null;
  disputed: boolean;
  /** Similar audits: what this one shares with the audit being viewed, most telling first. */
  reasons: string[];
}

const STOP = new Set(
  (
    "a an the and or but if of to in on at by for with from into onto over under about after before than then that this these those there their " +
    "they them its it's his her him she he we our you your are was were be been being is am has have had do does did not no yes all any some " +
    "each every more most other such only also just very can could may might will would should shall must one two three first last new old " +
    "says said say shows show showing shown claims claim claimed claiming appears appear alleged allegedly reportedly purportedly real fake " +
    "post posts article articles video videos image images photo photos picture pictures clip clips ad ads advert adverts advertisement sponsored " +
    "promoted promotion paid message messages email emails event events product products vendor vendors website websites site sites page pages " +
    "account accounts user users people person online social media facebook instagram tiktok twitter youtube reddit threads screenshot iphone " +
    "phone material content audit audited troonooz store stores shop shops sale sales sell selling sold buy buying price prices deal deals offer " +
    "offers free official viral trending breaking via per like make made get got how why what when where which who whom while here now today " +
    "off out up down right left back still even much many really"
  ).split(/\s+/),
);

/** The words that say what a piece of text is about: lowercased, plain plurals made singular, common words left out. */
export function topicWords(text: string): string[] {
  const out = new Set<string>();
  const plain = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
  for (const raw of plain.match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) ?? []) {
    let w = raw.replace(/'s$/, "");
    if (/^\d+$/.test(w) || w.length < 3 || STOP.has(w)) continue;
    if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    if (!STOP.has(w)) out.add(w);
  }
  return [...out];
}

const tidy = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(inc|llc|ltd|co|corp|official|store|shop)\b/g, " ")
    .trim()
    .replace(/\s+/g, " ");

/** The title's own words, without its kind ("Ad: 90%-off designer handbags" → "90%-off designer handbags"). */
const titleWords = (subject: string) => subject.replace(/^[^:]{1,24}:\s*/, "");

export function profileOf(rec: AnalysisRecord): AuditProfile {
  const r = rec.report;
  const subject = r.content.subject ?? "";
  const domains = new Set<string>();
  for (const d of [...(rec.domains ?? []).map((x) => x.domain), r.site?.domain ?? "", r.vendor?.website ?? ""]) {
    const dom = domainOf(d);
    if (dom && !isPlatformDomain(dom)) domains.add(dom);
  }
  const text = [titleWords(subject), r.verdict.headline, r.content.description, r.vendor?.name, r.product?.name].filter(Boolean).join(" ");
  return {
    id: rec.id,
    created_at: rec.created_at,
    demo: rec.demo,
    subject,
    summary: (r.summary ?? "").slice(0, 300),
    type: r.content.type,
    platform: (r.content.platform ?? "").trim().toLowerCase(),
    vendor: tidy(r.vendor?.name),
    vendorName: (r.vendor?.name ?? "").trim(),
    product: tidy(r.product?.name),
    hasProduct: Boolean(r.product?.name),
    hasNews: Boolean(r.news?.claims?.length),
    domains: [...domains],
    words: topicWords(text),
  };
}

/** The audits on the Recent Audits tree, from a list sorted newest first. */
export function pickRecent<T extends { created_at: string }>(newestFirst: T[], now = Date.now()): T[] {
  const since = now - RECENT.hours * 3_600_000;
  const within = newestFirst.filter((r) => Date.parse(r.created_at) >= since).slice(0, RECENT.max);
  return within.length >= RECENT.min ? within : newestFirst.slice(0, RECENT.min);
}

/** What the kinds of content are called in "Also a …". */
const KIND_WORD: Record<string, string> = {
  social_post: "post",
  news_article: "news article",
  advertisement: "ad",
  marketplace_listing: "listing",
  online_store: "store",
  web_page: "web page",
  image: "picture",
  video: "video",
  message: "message",
};

export interface SimilarMatch {
  id: string;
  score: number;
  reasons: string[];
}

/**
 * Other audits like `target`, strongest first. `sameStory` and `sameMedia` are audits the knowledge
 * base already ties to it (the same story, or the same picture or video).
 */
export function pickSimilar(
  target: AuditProfile,
  pool: AuditProfile[],
  links: { sameStory?: Iterable<string>; sameMedia?: Iterable<string> } = {},
): SimilarMatch[] {
  const others = pool.filter((p) => p.id !== target.id && p.demo === target.demo);
  const story = new Set(links.sameStory ?? []);
  const media = new Set(links.sameMedia ?? []);
  // How rare a word or website is among these audits: sharing a rare one says more.
  const n = others.length + 1;
  const df = new Map<string, number>();
  for (const p of [target, ...others]) for (const k of new Set([...p.words, ...p.domains.map((d) => `@${d}`)])) df.set(k, (df.get(k) ?? 0) + 1);
  const idf = (k: string) => Math.log((n + 1) / (df.get(k) ?? 1));

  const matches: SimilarMatch[] = [];
  for (const p of others) {
    const parts: { score: number; reason: string }[] = [];
    if (story.has(p.id)) parts.push({ score: 10, reason: "Same story" });
    if (media.has(p.id)) parts.push({ score: 8, reason: "Same picture or video" });
    if (target.vendor && target.vendor === p.vendor) parts.push({ score: 6, reason: `Same seller: ${target.vendorName}` });
    const site = target.domains.filter((d) => p.domains.includes(d)).sort((a, b) => idf(`@${b}`) - idf(`@${a}`))[0];
    if (site) parts.push({ score: Math.min(5, 2 * idf(`@${site}`)), reason: `Same website: ${site}` });
    if (target.product && target.product === p.product) parts.push({ score: 4, reason: "Same product" });
    const shared = target.words.filter((w) => p.words.includes(w)).sort((a, b) => idf(b) - idf(a));
    const topic = Math.min(6, 0.9 * shared.reduce((sum, w) => sum + idf(w), 0));
    if (topic >= 1.2) parts.push({ score: topic, reason: `Also about ${shared.slice(0, 2).join(", ")}` });

    // Being the same kind of thing counts a little, up to a limit.
    let kind = 0;
    const kinds: string[] = [];
    if (target.type === p.type && KIND_WORD[p.type]) {
      kind += 1.5;
      kinds.push(`Also ${/^[aeiou]/.test(KIND_WORD[p.type]!) ? "an" : "a"} ${KIND_WORD[p.type]}`);
    }
    if (target.hasProduct && p.hasProduct) {
      kind += 1;
      kinds.push("Also a product");
    }
    if (target.hasNews && p.hasNews) {
      kind += 1;
      kinds.push("Also a news story");
    }
    if (target.platform && target.platform === p.platform) kind += 0.5;
    kind = Math.min(SIMILAR.kindCap, kind);

    const score = parts.reduce((sum, x) => sum + x.score, 0) + kind;
    const reasons = [...parts.sort((a, b) => b.score - a.score).map((x) => x.reason), ...kinds];
    if (score >= 1.5 && reasons.length) matches.push({ id: p.id, score: Math.round(score * 100) / 100, reasons });
  }
  matches.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  const strong = matches.filter((m) => m.score >= SIMILAR.strong);
  if (strong.length >= SIMILAR.min) return strong.slice(0, SIMILAR.max);
  return matches.slice(0, Math.max(strong.length, SIMILAR.min));
}

/** An audit as the umbrella trees show it. */
export function relatedAudit(s: RecordSummary, p: AuditProfile | undefined, reasons: string[] = []): RelatedAudit {
  return {
    id: s.id,
    created_at: s.created_at,
    subject: p?.subject ?? "",
    headline: s.headline,
    summary: p?.summary ?? "",
    rating: s.rating,
    trust_score: s.trust_score,
    content_type: s.content_type,
    platform: s.platform,
    thumbnail_url: s.thumbnail ? `/api/reports/${s.id}/thumbnail` : null,
    disputed: s.disputed,
    reasons,
  };
}
