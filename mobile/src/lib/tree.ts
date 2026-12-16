/**
 * Turns a report into what a review's screen shows: what was reviewed at the top, with its one score,
 * its verdict in words, and how sure and when (the dateline), then a short briefing made to fit on
 * one phone screen (the brief):
 *
 * - the verdict's headline and a brief high-level synopsis,
 * - the key issues, each a bold label and what was found, with the site that backs it,
 * - what people say: Reviews (customers) or What others say (fact-checkers, outlets, other people),
 * - the bottom line,
 * - and, folded away until Sources is tapped, the sources.
 *
 * Under the review's screen hang its two child screens (`kids`): Ask AI, a chat about the review with
 * three suggested questions (`questions`), and the alternatives: Similar Products for something sold
 * or promoted, Trending Posts (a short feed of pages and social posts about similar stories) for an
 * article, post, or claim. The owner asked for these in December 2026, in place of the Full Review.
 *
 * The rest of the report (`topics`) is still gathered into three sections with no scores of their
 * own, as the website's Full Review shows it; the app no longer shows them.
 *
 * - Insight: the claims, and related reviews.
 * - Authenticity: images and video, the seller, the product, and the websites.
 * - Signals: red flags and green flags.
 *
 * Reports made before the briefing existed get one built from the rest of the report. While a review
 * runs, the same briefing grows as the report is written (`draftBrief`).
 */
import { CLAIM, CONTENT_TYPES, LIKELIHOOD, MEDIA, NEWS, OVERALL, PRODUCT, SEVERITY, VENDOR, auditTime, hostOf, label, scoreText, scoreTone, shownScore, type Tone } from "./labels";
import type { Colors } from "./theme";
import { reviewAlerts, type ShownAlert } from "./alerts";
import { canRefocus, fociOf } from "./refocus";
import { titleOf } from "./title";
import type { AnalysisRecord, RecordSummary, Report, ReportDraft, Reviews } from "./types";

export interface TreeLink {
  title: string;
  url: string;
}

export interface TreeLeaf {
  id: string;
  title: string;
  /** A short tag shown next to the title, e.g. "Supported" or "High". */
  badge?: string;
  tone: Tone;
  detail: string;
  url?: string;
  /** Another review to open (related reviews). */
  reportId?: string;
  /** Sources that back this finding (a claim's citations). */
  links?: TreeLink[];
}

/** A section of a branch, e.g. "Red flags" in Signals. */
export interface TreeGroup {
  id: string;
  title: string;
  badge?: string;
  tone: Tone;
  /** An emoji shown on the section. */
  icon: string;
  detail: string;
  url?: string;
  leaves: TreeLeaf[];
  /** A small line at the end of the open section, e.g. "Quick check · 5 minutes ago". */
  note?: string;
  /** A warning at the end of the open section. */
  warning?: string;
}

/** What a branch's card shows before it is opened, under its name. */
export interface TreeSummary {
  /** "scores": short label and number pairs that sit side by side; "lines": one short line each. */
  kind: "scores" | "lines";
  /** A line in the branch's color above the items. */
  head?: string;
  items: { label: string; value?: string; tone: Tone }[];
}

export interface TreeTopic extends TreeGroup {
  /** Shown first when the branch is open, in larger type. */
  lead?: boolean;
  /** Highlight this branch (the step a running check is on). */
  glow?: boolean;
  /** The branch's sections, each of which opens on its own. */
  groups?: TreeGroup[];
  /** Shown on the card instead of the badge. */
  summary?: TreeSummary;
}

export interface TreeRoot {
  /** What was reviewed, as its title, e.g. "Dallas Airport iPad Theft" (see title.ts). */
  subject: string;
  verdict: string;
  /** The verdict in a few plain words, under the title: "True story • wrong date" ("" for older reports). */
  tag: string;
  /** The trust score ("–" when there was nothing to score): the one score a review shows. */
  value: string;
  tone: Tone;
  headline: string;
  /** "High confidence" etc. */
  confidence: string;
  /** When the review ran, in the phone's time zone: "Dec 5, 3:42 PM". */
  when: string;
  /** At the top, under the verdict: how sure, and when the review ran ("High confidence · Dec 5, 3:42 PM"). */
  dateline: string;
  /** Why the score is what it is. */
  why: string;
  /** Quick or thorough, and how long it took. */
  meta: string;
  disputed: boolean;
  /** A small picture of what was checked, when the server kept one. */
  thumbnail?: string;
}

/** A small link after a finding: the site's short name ("scamraven") and the page. */
export interface BriefLink {
  name: string;
  url: string;
}

/** One of the findings that matter most: a bold label, then what was found. */
export interface BriefIssue {
  id: string;
  /** "" when there is none (older reports' flags about nothing in particular). */
  label: string;
  text: string;
  tone: Tone;
  link?: BriefLink;
}

/** What people say, under its heading. */
export interface BriefReviews {
  /** "Reviews" (customers), or "What others say" (fact-checkers, outlets, other people). */
  title: string;
  /** Where from, the rating, and how many, e.g. "Trustpilot 4.0/5 · ~300 reviews" ("" when not known). */
  from: string;
  /** The gist in a word, in its tone before the text ("Mixed", "Debunked"); "" when there is none. */
  verdict: string;
  tone: Tone;
  text: string;
  link?: BriefLink;
}

/** One of the sources, folded under the briefing: its title in light blue, linking straight to it. */
export interface BriefSource {
  id: string;
  title: string;
  /** The site's short name ("apnews"). */
  site: string;
  url: string;
  /** The page never came up in the research, so it's shown with a caution. */
  unseen: boolean;
}

/**
 * Under a product review's briefing, a link to the product's page (the owner asked for it in
 * December 2026), with a warning when the review scored below 86 as shown (anything but green).
 */
export interface BriefProduct {
  /** "Product page" (the page it's sold on), or "Store website" when only the store's site is known. */
  label: string;
  link: BriefLink;
  /** Where it goes: "luxebags-outlet.com". */
  host: string;
  /** "Scored 18: troonooz advises against buying here." ("" at 86 and over). */
  warning: string;
  /** Claude's score and the rating, for the warning's color. */
  score: number;
  rating: string;
}

/** One of the links at the bottom of the briefing: a top source, or a trusted vendor. */
export interface BriefTopItem {
  id: string;
  /** The source's title, or the vendor's name, in light blue. */
  name: string;
  /** A vendor: why it can be trusted ("" for a source). */
  why: string;
  /** Where the link goes, shown small: the site's short name ("apnews"), or "web search" when the vendor's own page didn't come up in the research. */
  site: string;
  url: string;
}

/**
 * At the bottom of a review's briefing (the owner asked for both in December 2026): **Top Sources**
 * on a post review, up to 3 sources that give the best account of the story; **Top Alternatives** on
 * a product review, up to 3 vendors with a trustworthy history. Every one is a link.
 */
export interface BriefTop {
  kind: "sources" | "vendors";
  title: string;
  items: BriefTopItem[];
}

/** A step of a running review, shown under its briefing while the report is written. */
export interface LiveStep {
  id: string;
  icon: string;
  text: string;
  /** The step happening now (the newest). */
  now: boolean;
}

/** The review as a short briefing that fits on one phone screen, under its title and its one score. */
export interface Brief {
  headline: string;
  /**
   * What the review found, or already knew, that changes everything, right under the headline (the owner
   * asked for these near the top of the review in December 2026): "⚠ False claim: …" (none: nothing shows).
   */
  alerts?: ShownAlert[];
  synopsis: string;
  /** "Key issues", or "Key findings" when none of them counts against it. */
  issuesTitle: string;
  issues: BriefIssue[];
  reviews: BriefReviews | null;
  bottomLine: string;
  /** How it was reviewed: "Quick review · took 20s" (how sure and when are at the top, in the dateline). */
  note: string;
  warning?: string;
  /** The sources, folded under the briefing until Sources is tapped (none: no Sources link). */
  sources: BriefSource[];
  /** A product review: a link to the product's page, with a warning below 86 (absent otherwise). */
  product?: BriefProduct;
  /** Top Sources (a post review) or Top Alternatives (a product review), at the bottom (absent when there are none). */
  top?: BriefTop;
  /** While the review runs: its latest steps, under what's been written so far (absent once it's done). */
  live?: LiveStep[];
}

/** One of the alternatives: a better product, seller, or outlet, with why, and its site as a small link. */
export interface AltItem {
  id: string;
  name: string;
  why: string;
  link?: BriefLink;
}

/** The alternatives' screen: Similar Products (products and sellers) or Trending Posts (pages and social posts about similar stories). */
export interface Alternatives {
  kind: "products" | "posts";
  title: string;
  items: AltItem[];
  /** Said instead when there are none. */
  empty: string;
}

/**
 * A child screen hanging under the review's screen. Tapping it opens the next screen, with what it
 * holds: Ask AI (a chat about the review), or the alternatives.
 */
export interface TreeKid {
  id: "ask" | "alternatives";
  title: string;
  icon: string;
}

export interface Tree {
  root: TreeRoot;
  /** The one-screen briefing. */
  brief: Brief;
  /** The rest of the report, as the website's Full Review shows it: Insight, Authenticity, and Signals, in that order (not shown in the app). */
  topics: TreeTopic[];
  /** The alternatives, on their own child screen (null when the review has no such screen). */
  alternatives: Alternatives | null;
  /** Ask AI's three suggested questions. */
  questions: string[];
  /** Whether Ask AI offers "Correct the focus of this review" (posts and products), and the other focuses it offers. */
  refocus: { foci: string[] } | null;
  /** The child screens under the review's screen, in order: Ask AI, then the alternatives. */
  kids: TreeKid[];
}

/**
 * How much shows. Every finding in the Full Review is a bullet that fits on one line of a phone
 * (about 38 characters), two only when it must (`bullet`); a cut one shows in full when tapped.
 * `line` is for names, such as a source's title. The briefing shows at most three key issues.
 */
const LIMITS = { claims: 6, media: 4, flags: 6, sources: 10, pros: 3, related: 6, bullet: 80, line: 46, issues: 3, label: 24, products: 3, posts: 5, questions: 3 };

const sameUrl = (a: string, b: string) => a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();

/** The color of a branch or section: its verdict color, or a distinct color for information-only ones. */
export function branchColor(topic: Pick<TreeGroup, "id" | "tone">, c: Colors): string {
  if (topic.tone !== "neutral") return c.tone[topic.tone];
  if (topic.id === "sources" || topic.id === "websites") return c.hue.sky;
  if (topic.id === "related") return c.hue.violet;
  if (topic.id === "story") return c.hue.rose;
  if (topic.id === "next") return c.accent;
  return c.tone.neutral;
}

const SHOT = String.raw`(?:screen\s?shot|screen\s?grab|screen\s?capture|screen\s?recording)s?`;
const DEVICE = String.raw`(?:apple\s+)?(?:iphone|ipad|ios|android|phone|mobile|smartphone|cell\s?phone)`;
const JOINER = String.raw`(?:\s+(?:of|showing|from|with|taken\s+(?:of|on)))?\s*[:\-–—]?\s*`;

/**
 * Takes out any mention that the material is a screenshot or which device it came from ("iPhone
 * screenshot of …"): what matters is what it shows.
 */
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

/**
 * For a sentence: only a leading "An iPhone screenshot of …" is taken out, since later mentions may
 * be part of what the material shows ("a post sharing a screenshot of a tweet").
 */
function withoutDeviceLead(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  const m = new RegExp(String.raw`^(?:(?:this\s+is\s+)?(?:an?\s+|the\s+)?(?:${DEVICE}\s+)?${SHOT}${JOINER})`, "i").exec(t);
  if (!m || !m[0]) return t;
  const rest = t.slice(m[0].length).replace(/^(?:an?|the)\s+/i, "");
  return rest ? `${rest[0]!.toUpperCase()}${rest.slice(1)}` : t;
}

/** Cuts at a word boundary, for titles and bullets. */
export function clipWords(s: string, n: number): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > n * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, "")}…`;
}

/**
 * What was reviewed, as its title: a short name for what it's about, in Title Case, never the kind of
 * thing or the site it was on ("Dallas Airport iPad Theft"; see title.ts). From the report's own subject, or (for reports
 * made before it existed) the start of its description, or else the kind of content.
 */
export function subjectOf(content: Report["content"]): string {
  const own = withoutDevice(content.subject ?? "");
  if (own) return clipWords(titleOf(own, content), 70);
  let d = withoutDevice(content.description ?? "");
  d = d.replace(/^(?:this is\s+)?(?:an?|the)\s+(?:photo(?:graph)?|picture|image)\s+(?:of|showing)\s+/i, "");
  d = d.replace(/^(?:an?|the)\s+/i, "");
  // The first clause is usually enough: "Facebook post showing a flooded highway, captioned …".
  const comma = d.indexOf(", ");
  if (comma >= 20) d = d.slice(0, comma);
  d = d.replace(/[.\s]+$/, "");
  if (d) return clipWords(titleOf(`${d[0]!.toUpperCase()}${d.slice(1)}`, content), 70);
  return CONTENT_TYPES[content.type] ?? "Content";
}

/**
 * A finding as a bullet: one line, two at most (cut at a word, with the rest when tapped). `more` is
 * what tapping it shows besides the full text.
 */
function bullet(id: string, text: string, tone: Tone, more = "", badge?: string, n = LIMITS.bullet): TreeLeaf {
  const full = text.trim().replace(/\s+/g, " ");
  const title = clipWords(full, n);
  const detail = [title === full ? "" : full, more].filter(Boolean).join("\n");
  return { id, title, badge, tone, detail: detail || title };
}

function rank(severity: string): number {
  return ({ critical: 4, high: 3, medium: 2, low: 1 } as Record<string, number>)[severity] ?? 0;
}

/**
 * The verdict in a few plain words, under the title and next to the score: "True story • wrong
 * date". Older reports have no such words, so it is their verdict ("Untrustworthy"). How sure it is
 * shows on the line under it, with when the review ran (`dateline`).
 */
export function verdictLine(root: Pick<TreeRoot, "verdict" | "tag">): string {
  return root.tag || root.verdict;
}

/** A site's short name, for the small link after a finding: "https://www.scamraven.com/x" → "scamraven". */
export function siteName(url: string): string {
  const parts = hostOf(url).toLowerCase().split(".").filter(Boolean);
  const n = parts.length;
  if (n < 2) return parts[0] ?? "";
  // "bbc.co.uk", "abc.net.au": the name comes before the two-part ending.
  const twoPart = n >= 3 && parts[n - 1]!.length === 2 && /^(?:co|com|net|org|gov|ac|edu)$/.test(parts[n - 2]!);
  return parts[twoPart ? n - 3 : n - 2]!;
}

export function linkOf(url: string | undefined): BriefLink | undefined {
  const u = (url ?? "").trim();
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(u)) return undefined;
  const name = siteName(u);
  return name ? { name, url: u } : undefined;
}

/** What an older report's red flag is about, as a key issue's label. */
const FLAG_ABOUT: Record<string, string> = { news: "Claims", vendor: "Seller", media: "Image", general: "" };

/** A concern in the verdict's own color when the verdict is a poor one; otherwise in amber. */
const concernTone = (verdict: Tone): Tone => (verdict === "bad" || verdict === "warn" ? verdict : "caution");

/**
 * The findings that matter most, at most three: the report's own key issues, or (for reports made
 * before them) its worst red flags, or else its best green ones.
 */
export function keyIssues(r: Report, verdict: Tone): BriefIssue[] {
  const own = (r.key_issues ?? []).filter((k) => k.text?.trim());
  if (own.length) {
    return own.slice(0, LIMITS.issues).map((k, i) => ({
      id: `issue-${i}`,
      label: clipWords((k.label ?? "").replace(/[\s:]+$/, ""), LIMITS.label),
      text: k.text.trim().replace(/\s+/g, " "),
      tone: k.signal === "concern" ? concernTone(verdict) : k.signal === "reassuring" ? "good" : "neutral",
      link: linkOf(k.source_url),
    }));
  }
  const red = [...r.red_flags].sort((a, b) => rank(b.severity) - rank(a.severity)).slice(0, LIMITS.issues);
  if (red.length) {
    return red.map((f, i) => {
      const [, t] = label(SEVERITY, f.severity);
      return { id: `issue-${i}`, label: FLAG_ABOUT[f.category] ?? "", text: f.description.trim().replace(/\s+/g, " "), tone: t === "neutral" ? "caution" : t };
    });
  }
  return (r.green_flags ?? [])
    .filter((g) => g.trim())
    .slice(0, LIMITS.issues)
    .map((g, i) => ({ id: `issue-${i}`, label: "", text: g.trim(), tone: "good" as Tone }));
}

/** The gist of what people say, in a word, by what they are talking about. */
const REVIEW_WORDS: Record<Reviews["kind"], Record<Reviews["tone"], string>> = {
  customer_reviews: { positive: "Positive", mixed: "Mixed", negative: "Negative", none: "" },
  coverage: { positive: "Backed up", mixed: "Disputed", negative: "Debunked", none: "" },
};
const REVIEW_TONES: Record<Reviews["tone"], Tone> = { positive: "good", mixed: "caution", negative: "bad", none: "neutral" };

/** Where reviews come from, with the rating and how many: "Trustpilot 4.0/5 · ~300 reviews". */
function reviewsFrom(v: Reviews): string {
  const where = [v.source?.trim(), v.rating?.trim()].filter(Boolean).join(" ");
  let count = (v.count ?? "").trim();
  // "~300" → "~300 reviews"; "2 threads" and "12K ratings" say what they count already.
  if (count && v.kind === "customer_reviews" && !/[a-z]{3,}/i.test(count)) count = `${count} reviews`;
  return [where, count].filter(Boolean).join(" · ");
}

/**
 * What customers say about the seller, store, or product, or what fact-checkers, outlets, and other
 * people say about a post or story. Reports made before reviews use what independent sources said
 * about the product or the seller; null when there is nothing to report.
 */
export function reviewsOf(r: Report): BriefReviews | null {
  const own = r.reviews;
  if (own && own.text?.trim()) {
    const kind: Reviews["kind"] = own.kind === "customer_reviews" ? "customer_reviews" : "coverage";
    return {
      title: kind === "customer_reviews" ? "Reviews" : "What others say",
      from: reviewsFrom({ ...own, kind }),
      verdict: REVIEW_WORDS[kind][own.tone] ?? "",
      tone: REVIEW_TONES[own.tone] ?? "neutral",
      text: own.text.trim().replace(/\s+/g, " "),
      link: linkOf(own.source_url),
    };
  }
  const older = (map: Record<string, [string, Tone]>, rating: string, text: string | undefined): BriefReviews | null => {
    const t = text?.trim().replace(/\s+/g, " ");
    if (!t) return null;
    const [word, tone] = label(map, rating);
    const known = rating !== "unknown";
    return { title: "Reviews", from: "", verdict: known ? word : "", tone: known ? tone : "neutral", text: t };
  };
  return (r.product && older(PRODUCT, r.product.rating, r.product.summary)) || (r.vendor && older(VENDOR, r.vendor.rating, r.vendor.reputation_summary)) || null;
}

/** A brief high-level synopsis: the report's own, or (for older reports) its background, or what it shows. */
export function synopsisOf(r: Report): string {
  const own = withoutDeviceLead(r.synopsis ?? "");
  if (own) return own;
  const simple = (r.background?.simple ?? "").trim().replace(/\s+/g, " ");
  if (simple) return simple;
  return withoutDeviceLead(r.content.description ?? "");
}

type TreeRecord = Pick<AnalysisRecord, "id" | "report"> & Partial<Pick<AnalysisRecord, "story" | "input" | "created_at" | "duration_ms" | "demo" | "disputed" | "domains" | "alerts">>;

export function buildTree(record: TreeRecord, now = Date.now()): Tree {
  const r = record.report;
  // Every section of the Full Review, gathered into three branches at the end. None shows a score.
  const topics: TreeGroup[] = [];
  const sources = r.sources.slice(0, LIMITS.sources);

  // The sources, folded under the briefing until Sources is tapped: each links straight to its page.
  const sourceList: BriefSource[] = sources.map((s, i) => ({
    id: `source-${i}`,
    title: (s.title || hostOf(s.url)).trim().replace(/\s+/g, " "),
    site: siteName(s.url) || hostOf(s.url),
    url: s.url,
    unseen: s.seen === false,
  }));

  if (r.news) {
    topics.push({
      id: "news",
      title: "Claims",
      badge: label(NEWS, r.news.rating)[0],
      tone: scoreTone(r.news.score),
      icon: "\u{1F4F0}",
      detail: [r.news.source_assessment, r.news.context].filter(Boolean).join(" "),
      leaves: r.news.claims.slice(0, LIMITS.claims).map((c, i) => {
        const [b, t] = label(CLAIM, c.rating);
        const links = r.sources.filter((s) => c.source_urls.some((u) => sameUrl(u, s.url))).map((s) => ({ title: s.title || hostOf(s.url), url: s.url }));
        return { ...bullet(`claim-${i}`, c.claim, t, c.explanation, b), links: links.length ? links : undefined };
      }),
    });
  }

  if (r.vendor) {
    const v = r.vendor;
    topics.push({
      id: "seller",
      title: v.name || "The seller",
      badge: label(VENDOR, v.rating)[0],
      tone: scoreTone(v.score),
      icon: "\u{1F6CD}️",
      detail: [v.reputation_summary, v.offer_assessment].filter(Boolean).join(" "),
      url: v.website ? (/^https?:\/\//i.test(v.website) ? v.website : `https://${v.website}`) : undefined,
      leaves: [
        ...v.red_flags.slice(0, LIMITS.pros).map((f, i) => bullet(`seller-con-${i}`, f, "warn", "", "Concern")),
        ...v.green_flags.slice(0, LIMITS.pros).map((g, i) => bullet(`seller-pro-${i}`, g, "good", "", "Good sign")),
      ],
    });
  }

  if (r.product) {
    topics.push({
      id: "product",
      title: r.product.name || "The product",
      badge: label(PRODUCT, r.product.rating)[0],
      tone: scoreTone(r.product.score),
      icon: "\u{1F4E6}",
      detail: r.product.summary,
      leaves: [
        ...r.product.cons.slice(0, LIMITS.pros).map((c, i) => bullet(`con-${i}`, c, "warn", "", "Con")),
        ...r.product.pros.slice(0, LIMITS.pros).map((p, i) => bullet(`pro-${i}`, p, "good", "", "Pro")),
      ],
    });
  }

  const media = r.media?.items ?? [];
  if (media.length) {
    // The section is as good as its least authentic item.
    const worst = media.reduce((a, m) => (m.authenticity_score < a.authenticity_score ? m : a));
    const n = media.length;
    topics.push({
      id: "media",
      title: "Images & video",
      badge: `${label(MEDIA, worst.rating)[0]}${n > 1 ? ` · ${n} items` : ""}`,
      tone: scoreTone(worst.authenticity_score),
      icon: "\u{1F5BC}️",
      detail: `${n} item${n === 1 ? "" : "s"} checked for editing, AI generation, and original context.`,
      leaves: media.slice(0, LIMITS.media).map((m, i) => {
        const [b, t] = label(MEDIA, m.rating);
        const findings = m.findings.slice(0, 4).map((f) => `• ${f.observation}`);
        const odds = `AI-generated: ${LIKELIHOOD[m.ai_generated_likelihood] ?? m.ai_generated_likelihood}. Edited: ${LIKELIHOOD[m.manipulation_likelihood] ?? m.manipulation_likelihood}.`;
        return bullet(`media-${i}`, m.label || m.ref, t, [odds, m.provenance, ...findings].filter(Boolean).join("\n"), b, LIMITS.line);
      }),
    });
  }

  if (r.red_flags.length) {
    topics.push({
      id: "red",
      title: "Red flags",
      badge: `${r.red_flags.length} found`,
      tone: "bad",
      icon: "\u{1F6A9}",
      detail: "What raised concerns, most serious first.",
      leaves: [...r.red_flags]
        .sort((a, b) => rank(b.severity) - rank(a.severity))
        .slice(0, LIMITS.flags)
        .map((f, i) => {
          const [b, t] = label(SEVERITY, f.severity);
          // On one line: the flag's short label when it has one; the whole flag when tapped.
          const short = f.short?.trim();
          const leaf = bullet(`red-${i}`, short || f.description, t === "neutral" ? "caution" : t, "", b);
          return short && short !== f.description ? { ...leaf, detail: f.description } : leaf;
        }),
    });
  }

  const green = r.green_flags ?? [];
  if (green.length) {
    topics.push({
      id: "green",
      title: "Green flags",
      badge: `${green.length} found`,
      tone: "good",
      icon: "✅",
      detail: "What was reassuring.",
      leaves: green.slice(0, LIMITS.flags).map((g, i) => bullet(`green-${i}`, g, "good")),
    });
  }

  // The main website's own assessment (newer reports), then how old each website is.
  const site = siteOf(r);
  const sites = (record.domains ?? []).filter((d) => d.domain);
  const siteAge = site ? sites.find((d) => bareDomain(d.domain) === site.domain) : undefined;
  const ages = sites.filter((d) => d !== siteAge);
  if (site || ages.length) {
    const count = (site ? 1 : 0) + ages.length;
    const leaves = ages.map((d, i) => websiteLeaf(d, i));
    if (site) leaves.unshift(siteLeaf(site, siteAge));
    topics.push({
      id: "websites",
      title: count === 1 ? "Website" : "Websites",
      badge: site ? siteKind(site) : `${count} checked`,
      tone: site && !site.well_known ? scoreTone(site.score) : "neutral",
      icon: "\u{1F310}",
      detail: site ? "Who runs the website and how long it has existed. Brand-new sites selling things are a common scam sign." : "How long each website has existed. Brand-new sites selling things are a common scam sign.",
      leaves,
    });
  }

  const related = (record.story?.members ?? []).filter((m) => m.id !== record.id).slice(0, LIMITS.related);
  if (related.length) {
    topics.push({
      id: "related",
      title: "Related reviews",
      badge: `${related.length} more`,
      tone: "neutral",
      icon: "\u{1F9E9}",
      detail: record.story?.title ? `Other reviews of the same story: ${record.story.title}` : "Other reviews of the same story.",
      leaves: related.map((m) => ({
        ...bullet(`related-${m.id}`, m.headline, scoreTone(m.trust_score, m.rating), "", label(OVERALL, m.rating)[0]),
        reportId: m.id,
      })),
    });
  }

  const [verdict] = label(OVERALL, r.verdict.rating);
  const meta = [
    record.input?.mode === "quick" ? "Quick review" : record.input?.mode === "thorough" ? "Thorough review" : "",
    record.duration_ms ? `took ${Math.round(record.duration_ms / 1000)}s` : "",
    // A review refocused from Ask AI says so.
    record.input?.refocus ? "refocused" : "",
    record.demo ? "sample data" : "",
  ].filter(Boolean);
  const conf = r.verdict.confidence;
  const value = scoreText(r.verdict.trust_score, r.verdict.rating);
  const confidence = conf ? `${conf[0]!.toUpperCase()}${conf.slice(1)} confidence` : "";
  const when = record.created_at ? auditTime(record.created_at, now) : "";
  const root: TreeRoot = {
    subject: subjectOf(r.content),
    verdict,
    tag: (r.verdict.tag ?? "").trim().replace(/\s+/g, " "),
    value,
    tone: scoreTone(r.verdict.trust_score, r.verdict.rating),
    headline: r.verdict.headline,
    confidence,
    when,
    // How sure first ("Nothing to verify" has no score, so no confidence worth giving), then when.
    dateline: [value !== "–" ? confidence : "", when].filter(Boolean).join(" · "),
    why: r.verdict.score_reason ?? "",
    meta: meta.join(" · "),
    disputed: Boolean(record.disputed),
    thumbnail: record.input?.thumbnails.find((t) => t.dataUrl)?.dataUrl ?? undefined,
  };
  const issues = keyIssues(r, root.tone);
  const brief: Brief = {
    headline: (r.verdict.headline ?? "").trim(),
    alerts: reviewAlerts(record, now),
    synopsis: synopsisOf(r),
    issuesTitle: issues.some((k) => k.tone !== "good" && k.tone !== "neutral") || !issues.length ? "Key issues" : "Key findings",
    issues,
    reviews: reviewsOf(r),
    bottomLine: (r.summary ?? "").trim().replace(/\s+/g, " "),
    note: root.meta,
    warning: root.disputed ? "You flagged this result as possibly wrong." : undefined,
    sources: sourceList,
    product: productLinkOf(r) ?? undefined,
    top: topOf(r) ?? undefined,
  };
  const full = branches(topics);
  const alternatives = alternativesOf(r);
  // Posts and products can be refocused, under Ask AI's chat. Its button says just Ask AI (the owner
  // asked to drop " / Refocus" from it in December 2026).
  const refocus = canRefocus(r) ? { foci: fociOf(r) } : null;
  const kids: TreeKid[] = [{ id: "ask", title: "Ask AI", icon: "\u2728" }];
  if (alternatives) kids.push({ id: "alternatives", title: alternatives.title, icon: alternatives.kind === "products" ? "\u{1F6CD}️" : "\u{1F4F0}" });
  return { root, brief, topics: full, alternatives, questions: questionsOf(r), refocus, kids };
}

/** Shown scores below this get a warning by a product review's link (the owner asked for this in December 2026): anything but green. */
export const PRODUCT_WARN_BELOW = 86;

/** The warning by a product review's link, by the score as shown: "" at 86 and over. */
export function productWarning(score: number, rating: string): string {
  if (rating === "nothing_to_check") return "";
  const shown = shownScore(score);
  if (shown >= PRODUCT_WARN_BELOW) return "";
  if (shown <= 50) return `Scored ${shown}: troonooz advises against buying here.`;
  if (shown <= 70) return `Scored ${shown}: be careful buying here.`;
  return `Scored ${shown}: check the details before you buy.`;
}

/** Social sites, whose home page says nothing about the product. */
const SOCIAL = new Set(["facebook.com", "fb.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "youtube.com", "reddit.com", "pinterest.com", "threads.net", "threads.com", "snapchat.com", "linkedin.com"]);

/** A store's site ("acme.com" or its address) as a link to open, or "" for none or a social site. */
function storeUrl(site: string | undefined): string {
  const s = (site ?? "").trim();
  if (!s || /\s/.test(s)) return "";
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  const host = hostOf(url).toLowerCase();
  const social = [...SOCIAL].some((s) => host === s || host.endsWith(`.${s}`));
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !social ? url : "";
}

/**
 * A product review's link to the product's page: the page the report found it sold on, or else the
 * seller's or store's website. Null for anything that isn't sold, or when there's no such page.
 */
export function productLinkOf(r: Report): BriefProduct | null {
  if (r.verdict.rating === "nothing_to_check" || !sellsSomething(r)) return null;
  const page = /^https?:\/\/\S+$/i.test((r.product_page ?? "").trim()) ? r.product_page!.trim() : "";
  const url = page || storeUrl(r.vendor?.website) || storeUrl(r.site?.domain);
  const link = linkOf(url);
  if (!link) return null;
  return {
    label: page ? "Product page" : "Store website",
    link,
    host: hostOf(url),
    warning: productWarning(r.verdict.trust_score, r.verdict.rating),
    score: r.verdict.trust_score,
    rating: r.verdict.rating,
  };
}

/** The most links at the bottom of a briefing. */
export const MAX_TOP = 3;

/** Two addresses for the same page: without the scheme, "www.", anything after "#", or a slash at the end. */
const pageKey = (url: string) =>
  url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/#.*$/, "")
    .replace(/\/+$/, "");

/** A web search for a vendor whose own page didn't come up in the review's research. */
export function vendorSearch(name: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(name.trim())}`;
}

/**
 * The links at the bottom of a review's briefing (the owner asked for them in December 2026).
 * A post review: **Top Sources**, up to 3 of the report's sources that give the best account of the
 * story (`top_sources`; reports from before those get their first sources, one from each site), only
 * pages the research surfaced. A product review: **Top Alternatives**, up to 3 vendors with a
 * trustworthy history (the report's `alternatives`), each linked to its own site, or to a web search
 * for it when its page didn't come up in the research. Null when there are none, or nothing to verify.
 */
export function topOf(r: Report): BriefTop | null {
  if (r.verdict.rating === "nothing_to_check") return null;
  if (sellsSomething(r)) {
    const items: BriefTopItem[] = [];
    for (const a of r.alternatives ?? []) {
      const name = (a.name ?? "").trim().replace(/\s+/g, " ");
      if (!name || items.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
      const link = linkOf(a.url);
      items.push({
        id: `top-${items.length}`,
        name,
        why: (a.why ?? "").trim().replace(/\s+/g, " ").replace(/[.\s]+$/, ""),
        site: link ? link.name : "web search",
        url: link ? link.url : vendorSearch(name),
      });
      if (items.length >= MAX_TOP) break;
    }
    return items.length ? { kind: "vendors", title: "Top Alternatives", items } : null;
  }
  const seen = r.sources.filter((s) => s.seen !== false && linkOf(s.url));
  let chosen: typeof seen;
  if (r.top_sources) {
    chosen = [];
    for (const u of r.top_sources) {
      const s = seen.find((x) => pageKey(x.url) === pageKey(u));
      if (s && !chosen.includes(s)) chosen.push(s);
    }
  } else {
    // Reports from before top sources: their first sources, one from each site.
    const sites = new Set<string>();
    chosen = seen.filter((s) => {
      const site = hostOf(s.url).toLowerCase();
      if (sites.has(site)) return false;
      sites.add(site);
      return true;
    });
  }
  const items = chosen.slice(0, MAX_TOP).map((s, i) => ({
    id: `top-${i}`,
    name: (s.title || hostOf(s.url)).trim().replace(/\s+/g, " "),
    why: "",
    site: siteName(s.url) || hostOf(s.url),
    url: s.url,
  }));
  return items.length ? { kind: "sources", title: "Top Sources", items } : null;
}

/** Questions to suggest when a report has none of its own (reports made before December 2026), by what was reviewed. */
const ASK_FALLBACK = {
  products: ["Is this seller safe to buy from?", "What should I watch out for?", "Where can I buy this safely?"],
  posts: ["Is this story true?", "Where did this come from?", "What should I watch out for?"],
  nothing: ["Is there anything here I should check?", "What does troonooz look for?", "How do I review something else?"],
};

/** Ask AI's three suggested questions: the report's own, topped up by kind when it has fewer. */
export function questionsOf(r: Report): string[] {
  const own = (r.questions ?? []).map((q) => q.trim().replace(/\s+/g, " ")).filter(Boolean);
  const kind = r.verdict.rating === "nothing_to_check" ? "nothing" : sellsSomething(r) ? "products" : "posts";
  const out = [...own];
  for (const q of ASK_FALLBACK[kind]) if (out.length < LIMITS.questions && !out.includes(q)) out.push(q);
  return out.slice(0, LIMITS.questions);
}

/** Kinds of material that sell or promote something: their alternatives are products and sellers. */
const SELLING = new Set(["advertisement", "marketplace_listing", "online_store"]);
/** Kinds of material that report or claim something: their alternatives are trending posts. */
const REPORTING = new Set(["news_article", "social_post", "web_page", "video", "message"]);

/** Whether the report is about something sold or promoted (as the server decides it). */
export function sellsSomething(r: Pick<Report, "vendor" | "product" | "content">): boolean {
  return Boolean(r.vendor || r.product) || SELLING.has(r.content.type);
}

/** What kind of review a finished report is, as the server's list says (`summarize` in src/server/store.ts). */
export function recordKind(r: { report: Pick<Report, "vendor" | "product" | "content" | "verdict"> }): "products" | "posts" | "nothing" {
  return r.report.verdict.rating === "nothing_to_check" ? "nothing" : sellsSomething(r.report) ? "products" : "posts";
}

/**
 * What kind of review a HQ row is, for its color: something sold or promoted (products),
 * a post, article, or claim (posts), or nothing to verify. Servers from December 2026 send it;
 * older ones are judged by the kind of material.
 */
export function scoopKind(s: Pick<RecordSummary, "kind" | "content_type" | "rating">): "products" | "posts" | "nothing" {
  if (s.kind) return s.kind;
  if (s.rating === "nothing_to_check") return "nothing";
  return SELLING.has(s.content_type) ? "products" : "posts";
}

/**
 * The alternatives' screen, by what was reviewed: Similar Products (the product on its maker's site,
 * then similar products from other brands) for something sold or promoted, Trending Posts (a short
 * feed of pages and social posts people are sharing about similar stories) for an article, post, or
 * claim. None for something with nothing to verify, or nothing sold and no claims made, unless the
 * report lists some anyway. These are the report's own; the screen looks up more once it's opened
 * (see lib/finds.ts) and shows these only when that finds nothing.
 */
export function alternativesOf(r: Report): Alternatives | null {
  const own = (r.alternatives ?? []).filter((a) => a.name?.trim());
  const selling = sellsSomething(r);
  const reporting = Boolean(r.news) || REPORTING.has(r.content.type);
  if (r.verdict.rating === "nothing_to_check" && !own.length) return null;
  if (!selling && !reporting && !own.length) return null;
  const kind = selling ? "products" : "posts";
  const items: AltItem[] = own.slice(0, selling ? LIMITS.products : LIMITS.posts).map((a, i) => ({
    id: `alt-${i}`,
    name: a.name.trim().replace(/\s+/g, " "),
    why: (a.why ?? "").trim().replace(/\s+/g, " "),
    link: linkOf(a.url),
  }));
  const none = kind === "products" ? "No trustworthy similar products turned up in this review's research." : "No trending posts about this turned up in this review's research.";
  const older = kind === "products" ? "Reviews made before December 2026 don't list similar products. New reviews do." : "Reviews made before December 2026 don't list trending posts. New reviews do.";
  return {
    kind,
    title: kind === "products" ? "Similar Products" : "Trending Posts",
    items,
    empty: r.alternatives === undefined ? older : none,
  };
}

/** Which way a key issue counts, while it's being written (its signal is "" until it arrives). */
const SIGNAL_TONE = (signal: string, verdict: Tone): Tone => (signal === "concern" ? concernTone(verdict) : signal === "reassuring" ? "good" : "neutral");

/**
 * A running review's briefing, as far as the report has been written: the verdict's headline, the
 * synopsis, the key issues, what people say, and the bottom line, each appearing as Claude writes
 * it, with the latest steps under them. The screen keeps growing until the review is done, when the
 * finished briefing takes its place on the same screen.
 */
export function draftBrief(draft: ReportDraft | null, steps: LiveStep[], verdict: Tone): Brief {
  const d = draft;
  const issues: BriefIssue[] = (d?.key_issues ?? [])
    .filter((k) => k.text?.trim())
    .slice(0, LIMITS.issues)
    .map((k, i) => ({
      id: `issue-${i}`,
      label: clipWords((k.label ?? "").replace(/[\s:]+$/, ""), LIMITS.label),
      text: k.text.trim().replace(/\s+/g, " "),
      tone: SIGNAL_TONE(k.signal, verdict),
      link: linkOf(k.source_url),
    }));
  const rv = d?.reviews;
  let reviews: BriefReviews | null = null;
  if (rv && rv.text.trim()) {
    const kind: Reviews["kind"] = rv.kind === "customer_reviews" ? "customer_reviews" : "coverage";
    const tone = (["positive", "mixed", "negative", "none"] as const).find((t) => t === rv.tone) ?? "none";
    reviews = {
      title: kind === "customer_reviews" ? "Reviews" : "What others say",
      from: reviewsFrom({ ...rv, kind, tone }),
      verdict: REVIEW_WORDS[kind][tone] ?? "",
      tone: REVIEW_TONES[tone] ?? "neutral",
      text: rv.text.trim().replace(/\s+/g, " "),
      link: linkOf(rv.source_url),
    };
  }
  return {
    headline: (d?.headline ?? "").trim(),
    synopsis: withoutDeviceLead(d?.synopsis ?? ""),
    issuesTitle: issues.some((k) => k.tone !== "good" && k.tone !== "neutral") || !issues.length ? "Key issues" : "Key findings",
    issues,
    reviews,
    bottomLine: (d?.summary ?? "").trim().replace(/\s+/g, " "),
    note: "",
    sources: [],
    live: steps,
  };
}

type Site = NonNullable<Report["site"]>;

/** "https://www.Shop.example/sale" → "shop.example". */
function bareDomain(d: string): string {
  return d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

/** The report's main website, when it names one. */
function siteOf(r: Report): Site | null {
  const domain = bareDomain(r.site?.domain ?? "");
  return r.site && domain ? { ...r.site, domain } : null;
}

/** What kind of website it is, in words (its score isn't shown: a review shows one score). */
const siteKind = (site: Site) => (site.well_known ? "Well-known site" : "Little-known site");

/** The main website: whether it's well known and why it's trusted or not, with its age when known. */
function siteLeaf(site: Site, age: NonNullable<TreeRecord["domains"]>[number] | undefined): TreeLeaf {
  const aged = age ? websiteLeaf(age, 0) : null;
  return {
    id: "site-main",
    title: site.domain,
    badge: siteKind(site),
    tone: site.well_known ? "good" : scoreTone(site.score),
    detail: [site.summary, aged && aged.badge && !aged.detail.startsWith("Registration data") ? `${aged.badge}: ${aged.detail}` : ""].filter(Boolean).join(" "),
    url: `https://${site.domain}`,
  };
}

/** How long a website has existed, from its registration record. */
function websiteLeaf(d: NonNullable<TreeRecord["domains"]>[number], i: number): TreeLeaf {
  const url = `https://${d.domain}`;
  if (d.error) return { id: `site-${i}`, title: d.domain, badge: "No registration data", tone: "neutral", detail: `Registration data for ${d.domain} wasn't available.`, url };
  if (d.ageDays === null) return { id: `site-${i}`, title: d.domain, badge: "Date not published", tone: "neutral", detail: `${d.domain} doesn't publish when it was registered.`, url };
  const age = d.ageDays < 60 ? `${d.ageDays} days old` : d.ageDays < 730 ? `${Math.round(d.ageDays / 30.4)} months old` : `${Math.floor(d.ageDays / 365.25)} years old`;
  const tone: Tone = d.ageDays < 180 ? "warn" : d.ageDays < 365 ? "caution" : "good";
  const detail = `${d.domain} was registered ${d.registered ?? ""}${d.registrar ? ` with ${d.registrar}` : ""}.`.replace(" .", ".");
  return { id: `site-${i}`, title: d.domain, badge: age, tone, detail, url };
}

const SEVERE = new Set(["Critical", "High"]);
/** What Authenticity's sections are called in its badge. */
const SHORT: Record<string, string> = { media: "Images", seller: "Seller", product: "Product" };
/** Worst first, for a branch's color: the color of its most worrying section. */
const WORRY: Tone[] = ["bad", "warn", "caution", "ok", "good"];

/**
 * Gathers the sections into the Full Review's three branches, in the order they show on its screen:
 * Insight, Authenticity, Signals. Their badges say what's in them, with no scores.
 */
function branches(parts: TreeGroup[]): TreeTopic[] {
  const part = (id: string) => parts.find((p) => p.id === id);
  const some = (...ids: string[]) => ids.map(part).filter((p): p is TreeGroup => Boolean(p));
  const out: TreeTopic[] = [];

  const insight = some("news", "related");
  if (insight.length) {
    const claims = part("news")?.leaves.length ?? 0;
    const related = part("related")?.leaves.length ?? 0;
    out.push({
      id: "insight",
      title: "Insight",
      badge: [claims ? `${claims} claim${claims === 1 ? "" : "s"}` : "", related ? `${related} related` : ""].filter(Boolean).join(" · ") || undefined,
      tone: part("news")?.tone ?? "neutral",
      icon: "⚖️",
      detail: "",
      leaves: [],
      groups: insight,
    });
  }

  const checks = some("media", "seller", "product", "websites");
  if (checks.length) {
    const judged = new Set<Tone>(checks.map((g) => g.tone));
    out.push({
      id: "authenticity",
      title: "Authenticity",
      badge: checks.map((g) => SHORT[g.id] ?? g.title).join(" · "),
      tone: WORRY.find((t) => judged.has(t)) ?? "neutral",
      icon: "\u{1F50D}",
      detail: "",
      leaves: [],
      groups: checks,
    });
  }

  const red = part("red");
  const green = part("green");
  if (red || green) {
    const severe = red?.leaves.some((l) => SEVERE.has(l.badge ?? "")) ?? false;
    out.push({
      id: "signals",
      title: "Signals",
      badge: [red && `${red.leaves.length} red`, green && `${green.leaves.length} green`].filter(Boolean).join(" · "),
      tone: red ? (severe ? "bad" : "caution") : "good",
      icon: "\u{1F6A6}",
      detail: "",
      leaves: [],
      groups: some("red", "green"),
    });
  }
  return out;
}
