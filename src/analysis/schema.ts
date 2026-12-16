import * as z from "zod/v4";
import { boxFrom } from "./portrait.js";
import { cleanPlatform, lessViral, onlyAboutBeingAnAd, titleWithoutViral, withoutDevice, withoutDeviceLead } from "./wording.js";

/**
 * The structured report Claude submits through the `submit_report` tool.
 *
 * Kept deliberately flat and free of numeric/length constraints: strict tool
 * schemas don't support `minimum`/`maxLength`, so scores are clamped in
 * `normalizeReport` instead. Unknown string fields are "" rather than null to
 * keep the number of union-typed fields small.
 */

export const FOCUS_AREAS = ["news", "vendor", "media"] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];

export const CONTENT_TYPES = [
  "social_post",
  "news_article",
  "advertisement",
  "marketplace_listing",
  "online_store",
  "web_page",
  "image",
  "video",
  "message",
  "other",
] as const;

export const OVERALL_RATINGS = [
  "trustworthy",
  "mostly_trustworthy",
  "mixed",
  "questionable",
  "untrustworthy",
  "unverifiable",
  "nothing_to_check",
] as const;

/** Neutral score stored for "nothing_to_check" verdicts; the app shows no number for them. */
export const NOTHING_TO_CHECK_SCORE = 50;

export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;

export const NEWS_RATINGS = [
  "verified",
  "likely_true",
  "mixed",
  "unverified",
  "misleading",
  "likely_false",
  "false",
  "satire",
  "opinion",
] as const;

export const CLAIM_RATINGS = [
  "supported",
  "partly_supported",
  "unsupported",
  "contradicted",
  "unverifiable",
  "opinion",
] as const;

export const VENDOR_RATINGS = [
  "reputable",
  "established",
  "mixed",
  "caution",
  "high_risk",
  "likely_scam",
  "unknown",
] as const;

export const MEDIA_RATINGS = [
  "likely_authentic",
  "edited",
  "manipulated",
  "ai_generated",
  "out_of_context",
  "fabricated_screenshot",
  "inconclusive",
] as const;

export const PRODUCT_RATINGS = ["excellent", "good", "mixed", "poor", "unknown"] as const;

export const LIKELIHOODS = ["very_low", "low", "moderate", "high", "very_high", "unknown"] as const;
export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export const FLAG_CATEGORIES = ["news", "vendor", "media", "general"] as const;
export const SIGNALS = ["authentic", "suspicious", "neutral"] as const;
/** Whether a key issue counts against trusting the material, for it, or neither. */
export const ISSUE_SIGNALS = ["concern", "reassuring", "neutral"] as const;
/** What the reviews section holds: customers' reviews, or what fact-checkers, outlets, and others say. */
export const REVIEW_KINDS = ["customer_reviews", "coverage"] as const;
export const REVIEW_TONES = ["positive", "mixed", "negative", "none"] as const;

/** The most key issues a review's one-screen briefing shows. */
export const MAX_KEY_ISSUES = 3;

/**
 * The most alternatives a review's report lists: Similar Products for something sold or promoted,
 * Trending Posts otherwise (the owner renamed Similar Posts in December 2026). The app's screens
 * look up more of each after the review (see finds.ts); these are what they fall back on.
 */
export const MAX_SIMILAR_PRODUCTS = 3;
export const MAX_TRENDING_POSTS = 5;
/** The most alternatives of either kind (what the schema asks for). */
export const MAX_ALTERNATIVES = MAX_TRENDING_POSTS;

/**
 * The most Top Sources at the bottom of a post review's briefing (the owner asked for them in
 * December 2026): the sources that give the best account of the story. A product review has Top
 * Alternatives there instead: its alternatives, trustworthy vendors (at most `MAX_SIMILAR_PRODUCTS`).
 */
export const MAX_TOP_SOURCES = 3;

/** The suggested questions under Ask AI. */
export const MAX_QUESTIONS = 3;

/**
 * The other focuses Refocus offers, under Ask AI (the owner asked for it in December 2026): other
 * things in the material the reader may have meant the review to be about.
 */
export const MAX_OTHER_FOCI = 3;
/** The longest focus a reader can write for Refocus (characters). */
export const MAX_FOCUS_TEXT = 200;

/** Kinds of material that sell or promote something: their alternatives are Similar Products (as in the app). */
const SELLING_TYPES: ReadonlySet<string> = new Set(["advertisement", "marketplace_listing", "online_store"]);

/** Whether the report is about something sold or promoted (Similar Products), rather than a post, article, or claim (Trending Posts). */
export function sellsSomething(report: Pick<Report, "vendor" | "product" | "content">): boolean {
  return Boolean(report.vendor || report.product) || SELLING_TYPES.has(report.content.type);
}

const score = (what: string) =>
  z.number().describe(`Integer 0-100. ${what}`);

const ClaimSchema = z.object({
  claim: z.string().describe("The checkable factual claim, closely paraphrased in a few words so it fits on one line of a phone (under 45 characters)."),
  rating: z.enum(CLAIM_RATINGS),
  explanation: z.string().describe("What the evidence shows, in one short sentence (under 15 words)."),
  source_urls: z
    .array(z.string())
    .describe("URLs from your research that support this rating. Only URLs you actually saw."),
});

const NewsSchema = z.object({
  rating: z.enum(NEWS_RATINGS),
  score: score("How legitimate/accurate the news content is (100 = fully accurate and well sourced)."),
  claims: z.array(ClaimSchema).describe("The most important checkable claims, most consequential first (at most 4)."),
  source_assessment: z
    .string()
    .describe("Credibility of the outlet/account/author (real? track record? impersonation or parody?), in 1-2 short sentences."),
  context: z
    .string()
    .describe('Missing context, date problems (e.g. old story recirculated), or framing issues, in one sentence. "" if none.'),
  manipulation_tactics: z
    .array(z.string())
    .describe("Manipulation techniques present, as short phrases (e.g. outrage bait, false urgency, misleading headline)."),
});

const VendorSchema = z.object({
  name: z.string().describe('Seller, brand, store, or advertiser name. "" if unknown.'),
  website: z.string().describe('Vendor domain or URL if known. "" if unknown.'),
  rating: z.enum(VENDOR_RATINGS),
  score: score("How trustworthy the vendor and offer are (100 = well-established, reputable, safe to buy from)."),
  reputation_summary: z
    .string()
    .describe("What independent sources say (how long it has been in business, reviews and how many, complaints, scam reports, regulators), in 1-2 short sentences."),
  offer_assessment: z
    .string()
    .describe('Whether the price, claims, and terms are realistic, in one sentence. "" if not applicable.'),
  green_flags: z.array(z.string()).describe("Short phrases that each fit on one line of a phone: about 6 words (under 40 characters)."),
  red_flags: z.array(z.string()).describe("Short phrases that each fit on one line of a phone: about 6 words (under 40 characters)."),
});

const ProductSchema = z.object({
  name: z.string().describe('The product as advertised, e.g. "Striped knee-high tube socks". "" if unclear.'),
  rating: z.enum(PRODUCT_RATINGS),
  score: score(
    "Product quality and value for money, judged from independent reviews, ratings, materials or specs, and comparison with similar products (100 = excellent). Separate from whether the seller is trustworthy.",
  ),
  summary: z.string().describe("What independent sources say about the product's quality and value, in 1-2 short sentences."),
  pros: z.array(z.string()).describe("Short phrases that each fit on one line of a phone: about 6 words (under 40 characters)."),
  cons: z.array(z.string()).describe("Short phrases that each fit on one line of a phone: about 6 words (under 40 characters)."),
});

const FindingSchema = z.object({
  observation: z.string().describe("A specific, located observation (what and where) that fits on one line of a phone (under 12 words)."),
  signal: z.enum(SIGNALS).describe("Whether this observation points toward authentic, suspicious, or neither."),
});

const MediaItemSchema = z.object({
  ref: z
    .string()
    .describe('Evidence ID(s) this item covers, e.g. "img1", "img2.1", "vid1", or "img1 (photo inside the post)".'),
  label: z.string().describe('Short human label, e.g. "Flood photo in the post" or "Video clip.mp4".'),
  rating: z.enum(MEDIA_RATINGS),
  authenticity_score: score("Likelihood the media is an authentic, unaltered, correctly-contextualized capture (100 = certainly authentic)."),
  ai_generated_likelihood: z.enum(LIKELIHOODS),
  manipulation_likelihood: z.enum(LIKELIHOODS),
  findings: z.array(FindingSchema),
  provenance: z
    .string()
    .describe('Earliest known source or original context you found, in one sentence. "" if none found.'),
});

const MediaSchema = z.object({
  items: z.array(MediaItemSchema),
});

const RedFlagSchema = z.object({
  severity: z.enum(SEVERITIES),
  category: z.enum(FLAG_CATEGORIES),
  description: z.string().describe("Short phrase that fits on one line of a phone: about 6 words (under 40 characters)."),
  short: z.string().describe('The same flag in 2-4 words (under 22 characters), for a small label, e.g. "Known composite photo" or "Weeks-old store domain".'),
});

const SiteSchema = z.object({
  domain: z
    .string()
    .describe('The main website involved (the store selling it, the outlet publishing it, or the page the post links to), as a bare domain such as "shop-example.com". "" if there is none.'),
  well_known: z
    .boolean()
    .describe("True for a widely known, established site (for example amazon.com, nytimes.com, or a major brand's own site); false for a little-known one. False when there is no website."),
  score: score("How trustworthy the website is (100 = long-established and reputable). 50 when there is no website."),
  summary: z.string().describe('Why, in one short sentence (its age, who runs it, reviews, scam reports). "" when there is no website.'),
});

const BackgroundSectionSchema = z.object({
  title: z.string().describe('Short heading, e.g. "Who\'s involved", "How we got here", "Why it\'s circulating now", "What\'s disputed", "Key terms".'),
  body: z.string().describe("1-2 short sentences (under 40 words)."),
});

const BackgroundSchema = z.object({
  simple: z
    .string()
    .describe("1-2 everyday sentences (under 40 words): what this is about and the backstory a newcomer needs. Explains the topic; does not restate the verdict."),
  sections: z.array(BackgroundSectionSchema).describe("Deeper background for readers who tap to learn more (2-4 sections, most useful first; fewer if there is little backstory)."),
});

const SourceSchema = z.object({
  title: z.string(),
  url: z.string().describe("Exact URL as it appeared in your search or fetch results."),
  supports: z.string().describe("What this source shows, in one short sentence (under 15 words)."),
});

const KeyIssueSchema = z.object({
  label: z
    .string()
    .describe('What it is about, in 1-3 words, shown in bold, e.g. "Domain & owner", "Trust scores", "Stolen artwork", "Photo origin", "The quote".'),
  text: z
    .string()
    .describe(
      'What you found, specific and concrete (names, dates, numbers, who says so), in about 10 words (under 70 characters), e.g. "Registered March 2024 via Alibaba Cloud; owner hidden".',
    ),
  signal: z.enum(ISSUE_SIGNALS).describe("concern if it counts against trusting the material, reassuring if it counts for it, neutral otherwise."),
  source_url: z.string().describe('The URL from your research that best backs this, shown as a small link after it. "" if none.'),
});

const ReviewsSchema = z.object({
  kind: z
    .enum(REVIEW_KINDS)
    .describe(
      "customer_reviews for ratings and reviews of a seller, store, product, app, or service; coverage for what fact-checkers, news outlets, or other people say about a post, claim, image, or story.",
    ),
  source: z.string().describe('Where they come from, e.g. "Trustpilot", "Amazon", "Reddit", "Snopes and AFP". "" if from many places.'),
  rating: z.string().describe('The average rating as shown there, e.g. "4.0/5" or "2.1 stars". "" if none.'),
  count: z.string().describe('How many reviews or ratings, e.g. "~300" or "12K". "" if unknown.'),
  tone: z
    .enum(REVIEW_TONES)
    .describe(
      "Overall, what people say: positive, mixed, or negative (for coverage: positive if it backs the material up, negative if it debunks it); none if there is little or nothing.",
    ),
  text: z
    .string()
    .describe('The gist in one short sentence (under 20 words): what people praise, then what they complain about. "" if there is nothing to report.'),
  source_url: z.string().describe('The URL from your research that best backs this. "" if none.'),
});

const AlternativeSchema = z.object({
  name: z
    .string()
    .describe(
      'For a top alternative: the vendor, in 1-4 words (under 30 characters), e.g. "Apple Store", "Best Buy". For a trending post: the page\'s or post\'s own headline, or what the post says, shortened if needed (under 70 characters), e.g. "Photo of shark on flooded highway is fake".',
    ),
  why: z
    .string()
    .describe(
      'For a top alternative: why it can be trusted, specific and concrete, in about 8 words (under 55 characters), e.g. "Official seller; same iPad from $329", "Selling electronics since 1966; easy returns". For a trending post: who posted it and what it adds, in about 8 words, e.g. "AP News: traces the photo to a 2011 hurricane", "r/weather on Reddit: locals post the real flood".',
    ),
  url: z.string().describe('Its page from your research (the vendor\'s website or its page for the product, the article, or the post). "" if none.'),
});

export const ReportSchema = z.object({
  verdict: z.object({
    true_story_wrong_date: z
      .boolean()
      .describe(
        "true only when what it reports really happened, as described, and the main thing wrong is when: an old story shared as if it were new, or given the wrong date. Such a story scores at least 50. Otherwise false.",
      ),
    rating: z.enum(OVERALL_RATINGS),
    trust_score: score("Overall trustworthiness (see rubric in the instructions)."),
    confidence: z.enum(CONFIDENCE_LEVELS),
    tag: z
      .string()
      .describe(
        'The verdict in 2-5 plain words, shown under the title next to the score (under 28 characters). When part is right and part is wrong, say both, joined by " • ": "True story • wrong date", "Real photo • fake caption", "Real store • fake discount". Otherwise one phrase: "Accurate", "Likely scam", "Doctored photo", "Legit store", "Satire". For nothing_to_check, "Nothing to verify". Never the confidence or the score.',
      ),
    headline: z
      .string()
      .describe('Short verdict, at most about 60 characters, e.g. "Accurate: Musk Foundation matched Austin\'s $500K" or "Recycled hoax: doctored shark photo".'),
    points: z
      .array(z.string())
      .describe(
        'The 1-2 main reasons for the verdict, each 2-5 words (under 26 characters), shown under the score on a small card, e.g. "Photo is from 2011" or "Store is 3 weeks old". For nothing_to_check, what it is, e.g. "Ordinary group chat".',
      ),
    score_reason: z
      .string()
      .describe("One short sentence (under 15 words): what raised or lowered the score most. For nothing_to_check, why there is nothing to verify."),
    would_raise: z
      .string()
      .describe('What evidence would move the score higher, in one short sentence. "" if nothing could, or for nothing_to_check.'),
  }),
  portrait: z
    .object({
      x: z.number().describe("Its left edge, in percent of the picture's width (0-100)."),
      y: z.number().describe("Its top edge, in percent of the picture's height (0-100)."),
      w: z.number().describe("Its width, in percent of the picture's width."),
      h: z.number().describe("Its height, in percent of the picture's height."),
    })
    // A box that's missing or malformed is just no box: never a reason to reject the report.
    .catch({ x: 0, y: 0, w: 0, h: 0 })
    .describe(
      "Where, in the first picture you were given, the main subject of this review is shown: the post's own photo or video frame, or the product's picture, as a box. The app crops the picture to it for the review's portrait, so leave out the phone's status bar, the app's buttons and menus, comments, and other posts or ads around it. When the material has no photo of its own, the box around the post's or listing's main text. All four 0 when you were given no picture.",
    ),
  synopsis: z
    .string()
    .describe(
      'A brief high-level synopsis, in 1-2 short sentences (under 30 words): what this is and the overall picture, e.g. "Soulisfree.com is a real clothing store that ships orders, but it shows several red flags common to dropshipping operations."',
    ),
  key_issues: z
    .array(KeyIssueSchema)
    .describe(
      `The findings that matter most, most important first (at most ${MAX_KEY_ISSUES}; fewer when there is little to say). Concerns first; for trustworthy material, what makes it trustworthy.`,
    ),
  reviews: ReviewsSchema.describe(
    'What customers say about the seller, store, or product; or, for posts, claims, images, and stories, what fact-checkers, outlets, and other people say. Text "" and tone none when there is nothing to report.',
  ),
  summary: z
    .string()
    .describe(
      'The bottom line, in 1-2 short sentences (under 35 words): what it means for the reader and what to do, e.g. "Not a pay-and-vanish scam, but quality and shipping are poor. Buy only with a card you can dispute."',
    ),
  background: BackgroundSchema.describe("Plain-language background so the reader understands what they are looking at."),
  content: z.object({
    type: z.enum(CONTENT_TYPES),
    platform: z
      .string()
      .describe('Platform or site, e.g. "Facebook", "X", "TikTok", "Amazon", "nytimes.com". "" if unknown. Never the device or "screenshot".'),
    author: z.string().describe('Account, outlet, seller, or byline as shown. "" if unknown.'),
    published: z.string().describe('Publication date/time as shown or established. "" if unknown.'),
    description: z.string().describe("Neutral description of what the material shows and claims, in one sentence. Describe the material itself, not the screenshot or the phone it was captured on."),
    subject: z
      .string()
      .describe(
        'The title: a short name for the story or thing, like a newspaper headline, in Title Case (2-5 words, under 32 characters), naming who or where and what, without judging it, e.g. "Dallas Airport iPad Theft", "Shark on Flooded I-95", "90%-Off Designer Handbags", "Soulisfree Clothing Store", "Free Central Park Concert". Name a false claim as a claim, never as fact ("Moon Landing Hoax Claim", not "Moon Landing Faked"). No kind of thing before it ("Post:", "Ad:"), and don\'t name the site or app it was seen on (not "Facebook Post …" or "Instagram Ad …"). Never call it a screenshot or name the device (such as iPhone).',
      ),
  }),
  news: NewsSchema.nullable().describe("News/claims assessment, or null if the material makes no news or factual claims."),
  vendor: VendorSchema.nullable().describe("Vendor/seller assessment, or null if nothing is being sold or promoted."),
  product: ProductSchema.nullable().describe("Product quality assessment, or null if no specific product is advertised, sold, or reviewed."),
  media: MediaSchema.nullable().describe("Image/video authenticity assessment, or null if there is no photo or video content to assess."),
  site: SiteSchema.describe("The main website involved, if any, and how trustworthy it is."),
  product_page: z
    .string()
    .describe(
      'For something sold or promoted: the URL of the page where this exact product or offer is sold (the listing or store page the material shows or links to, or the product\'s page your research found), shown to the reader as a link. Only a URL that appeared in the material or your research. "" when nothing is sold or no such page turned up.',
    ),
  red_flags: z
    .array(RedFlagSchema)
    .describe("The most important concerning signals across news, seller, product, and media, most severe first (at most 5)."),
  green_flags: z
    .array(z.string())
    .describe("The most important reassuring signals across news, seller, product, and media (at most 5). Each one a plain string (not an object like red_flags): a short phrase that fits on one line of a phone, about 6 words (under 40 characters). [] if none."),
  recommendations: z.array(z.string()).describe("Concrete next steps for the reader (1-3), under 12 words each."),
  sources: z.array(SourceSchema).describe("The sources your verdict relies on."),
  top_sources: z
    .array(z.string())
    .describe(
      `Shown at the bottom of the briefing as Top Sources, for a post, article, claim, image, or story: the URLs of up to ${MAX_TOP_SOURCES} of your sources (each exactly as in sources) that give the best account of this story, the fullest and most reliable first (original reporting, a fact-check, an official statement), each from a different outlet. [] when something is sold or promoted, or when no source gives an account of it.`,
    ),
  alternatives: z
    .array(AlternativeSchema)
    .describe(
      `Shown as Top Alternatives or Trending Posts, best first. When something is sold or promoted, Top Alternatives (at most ${MAX_SIMILAR_PRODUCTS}), shown at the bottom of the briefing: vendors with a long, trustworthy history where the reader could buy this or something like it, such as the brand's official store or a long-established, well-reviewed retailer, each a different vendor, never the seller under review; only real, well-known ones you are confident about. Otherwise, for a post, article, claim, image, or story, Trending Posts (3-${MAX_TRENDING_POSTS} when your research found them): pages and social posts people are sharing now, every one about a different but similar story (the same kind of claim or event elsewhere, a related story, the wider topic), none about this same story, at most 2 from any one source, from news pages, fact-checks, and posts or threads on X, Reddit, TikTok, YouTube, Instagram, Facebook, the most widely shared first, each a real page your research found, with its URL. [] if none.`,
    ),
  questions: z
    .array(z.string())
    .describe(
      `${MAX_QUESTIONS} questions the reader might ask troonooz next about this material, shown as suggestions they can tap under Ask AI. Each specific to this material, under 50 characters, phrased as the reader would ask, e.g. "Is the 90% discount real?", "Where was this photo really taken?", "How do I get my money back?". Don't ask what the briefing already answers.`,
    ),
  other_foci: z
    .array(z.string())
    .describe(
      `1-${MAX_OTHER_FOCI} other things in this material the reader might have meant the review to be about instead of what you chose, offered under Ask AI when the reader says the review got the focus wrong: another post, ad, or product in the picture; a different claim; the seller rather than the product; the photo rather than its caption. Each a short name in Title Case, like the title (under 40 characters), e.g. "The Shoe Ad Below the Post", "Seller ShoeDealsHub", "Where the Flood Photo Came From". Never what this review is already about. [] when the material holds nothing else.`,
    ),
  limitations: z.array(z.string()).describe("What you could not check, briefly (1-3 short items)."),
});

export type Report = z.infer<typeof ReportSchema>;
export type Background = z.infer<typeof BackgroundSchema>;
export type ReportSource = z.infer<typeof SourceSchema>;

/** A source after grounding: `seen` is true when the URL appeared in this analysis's research. */
export type GroundedSource = ReportSource & { seen: boolean };
export type FinalReport = Omit<Report, "sources"> & { sources: GroundedSource[] };

const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));

/**
 * The trust score as people see it (the owner asked in December 2026 for scores weighted upward, so
 * that 50 reads as 75): Claude scores on the rubric's scale, and the app, website and notifications
 * show it curved. Below 50 it's half again (30 → 45), above 50 it's halfway to 100 (70 → 85), and
 * 0 and 100 stay put. Colors keep following the rubric's bands, on Claude's score.
 */
export function shownScore(score: number): number {
  const s = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  return Math.round(s <= 50 ? s * 1.5 : 75 + (s - 50) / 2);
}

/** The lowest score a true story with the wrong date gets: its facts hold up, only the timing is wrong. */
export const TRUE_STORY_FLOOR = 50;

/** Ratings below "mixed", which a true story with the wrong date is raised to. */
const BELOW_MIXED = new Set<string>(["questionable", "untrustworthy", "unverifiable"]);

/**
 * The verdict's rating and score, with the floor for a true story shared with the wrong date (the
 * owner asked for it in December 2026): at least 50 and "mixed", however harshly Claude scored it.
 */
export function withTrueStoryFloor<R extends string>(rating: R, score: number, trueStoryWrongDate: boolean): { rating: R | "mixed"; score: number } {
  if (!trueStoryWrongDate || rating === "nothing_to_check") return { rating, score };
  return { rating: BELOW_MIXED.has(rating) ? "mixed" : rating, score: Math.max(TRUE_STORY_FLOOR, score) };
}

/** The verdict's few words, tidied: one kind of separator, no trailing period. */
function cleanTag(tag: string | undefined, trueStoryWrongDate: boolean): string {
  const t = (tag ?? "")
    .trim()
    .replace(/\s*(?:[•·|]|\s-\s|\s–\s|\s—\s)\s*/g, " • ")
    .replace(/[.\s]+$/, "")
    .replace(/\s+/g, " ");
  return t || (trueStoryWrongDate ? "True story • wrong date" : "");
}

export type Reviews = z.infer<typeof ReviewsSchema>;
export type Alternative = z.infer<typeof AlternativeSchema>;

/** What a report says when there are no reviews or reactions to report. */
export const NO_REVIEWS: Reviews = { kind: "coverage", source: "", rating: "", count: "", tone: "none", text: "", source_url: "" };

/** Tidies the reviews; with nothing in them, they read as none. */
function normalizeReviews(r: Reviews | undefined): Reviews {
  if (!r) return NO_REVIEWS;
  const text = r.text.trim();
  if (!text) return NO_REVIEWS;
  return { ...r, source: r.source.trim(), rating: r.rating.trim(), count: r.count.trim(), text: lessViral(text), source_url: r.source_url.trim() };
}

/** A web address, or "" for anything else. */
function httpUrl(url: string | undefined): string {
  const u = (url ?? "").trim();
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u) ? u : "";
}

/** Lowercase letters and digits only, to tell whether two focuses are the same. */
const focusKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The other focuses Refocus offers: tidied, none twice, none the same as what the review is about. */
export function otherFoci(foci: string[] | undefined, subject: string): string[] {
  const seen = new Set<string>([focusKey(subject)]);
  const out: string[] = [];
  for (const raw of foci ?? []) {
    const f = titleWithoutViral(withoutDeviceLead(String(raw ?? "").replace(/\s+/g, " ").trim())).replace(/[.\s]+$/, "");
    const key = focusKey(f);
    if (!key || seen.has(key) || f.length > MAX_FOCUS_TEXT) continue;
    seen.add(key);
    out.push(f);
  }
  return out.slice(0, MAX_OTHER_FOCI);
}

/** Two addresses for the same page: without the scheme, "www.", anything after "#", or a slash at the end. */
const pageKey = (url: string) =>
  url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/#.*$/, "")
    .replace(/\/+$/, "");

/**
 * The Top Sources at the bottom of a post review's briefing: at most three of the report's own
 * sources, as their addresses are written there, none twice. None for something sold or promoted,
 * which has Top Alternatives there instead.
 */
function topSources(report: Report): string[] {
  if (sellsSomething(report)) return [];
  const own = new Map(report.sources.filter((s) => s.url.trim()).map((s) => [pageKey(s.url), s.url] as const));
  const out: string[] = [];
  for (const raw of report.top_sources ?? []) {
    const url = own.get(pageKey(String(raw ?? "")));
    if (url && !out.includes(url)) out.push(url);
  }
  return out.slice(0, MAX_TOP_SOURCES);
}

/** Clamp scores and tidy strings. Grounding is applied separately (see grounding.ts). */
export function normalizeReport(report: Report): Report {
  return {
    ...report,
    verdict: {
      ...report.verdict,
      ...(() => {
        const misdated = Boolean(report.verdict.true_story_wrong_date);
        const score = report.verdict.rating === "nothing_to_check" ? NOTHING_TO_CHECK_SCORE : clampScore(report.verdict.trust_score);
        const floored = withTrueStoryFloor(report.verdict.rating, score, misdated);
        return { true_story_wrong_date: misdated, rating: floored.rating, trust_score: floored.score, tag: lessViral(cleanTag(report.verdict.tag, misdated)) };
      })(),
      headline: lessViral(report.verdict.headline.trim()),
      points: (report.verdict.points ?? [])
        .map((p) => lessViral(p.trim()))
        .filter((p) => p && !onlyAboutBeingAnAd(p))
        .slice(0, 2),
      score_reason: report.verdict.score_reason.trim(),
      would_raise: report.verdict.rating === "nothing_to_check" ? "" : report.verdict.would_raise.trim(),
    },
    synopsis: lessViral(withoutDeviceLead(report.synopsis ?? "")),
    key_issues: (report.key_issues ?? [])
      .map((k) => ({ ...k, label: k.label.trim().replace(/[\s:]+$/, ""), text: lessViral(k.text.trim()), source_url: k.source_url.trim() }))
      // Being an ad isn't a finding (the owner asked for this in December 2026): "Paid ad: marked Sponsored" goes.
      .filter((k) => k.text && !onlyAboutBeingAnAd(k.label, k.text))
      .slice(0, MAX_KEY_ISSUES),
    reviews: normalizeReviews(report.reviews),
    alternatives: (report.alternatives ?? [])
      .map((a) => ({ name: lessViral(a.name.trim()), why: lessViral(a.why.trim()), url: a.url.trim() }))
      .filter((a) => a.name)
      .slice(0, sellsSomething(report) ? MAX_SIMILAR_PRODUCTS : MAX_TRENDING_POSTS),
    questions: (report.questions ?? [])
      .map((q) => lessViral(q.trim().replace(/\s+/g, " ")))
      .filter(Boolean)
      .slice(0, MAX_QUESTIONS),
    other_foci: otherFoci(report.other_foci, report.content.subject ?? ""),
    top_sources: topSources(report),
    product_page: sellsSomething(report) ? httpUrl(report.product_page) : "",
    // A box that can't be used (too small, or none given) is kept as no box.
    portrait: boxFrom(report.portrait) ?? { x: 0, y: 0, w: 0, h: 0 },
    summary: lessViral(report.summary.trim()),
    content: {
      ...report.content,
      platform: cleanPlatform(report.content.platform),
      description: withoutDeviceLead(report.content.description),
      subject: titleWithoutViral(withoutDevice(report.content.subject ?? "")),
    },
    news: report.news && {
      ...report.news,
      score: clampScore(report.news.score),
      claims: report.news.claims.map((c) => ({ ...c, source_urls: c.source_urls.filter(Boolean) })),
      manipulation_tactics: report.news.manipulation_tactics.filter((t) => !onlyAboutBeingAnAd(t)),
    },
    vendor: report.vendor && {
      ...report.vendor,
      score: clampScore(report.vendor.score),
      green_flags: report.vendor.green_flags.filter((g) => !onlyAboutBeingAnAd(g)),
      red_flags: report.vendor.red_flags.filter((f) => !onlyAboutBeingAnAd(f)),
    },
    product: report.product && { ...report.product, score: clampScore(report.product.score) },
    media: report.media && {
      items: report.media.items.map((m) => ({
        ...m,
        authenticity_score: clampScore(m.authenticity_score),
        // How one can tell it's an ad ("Sponsored label under the name") isn't worth a finding.
        findings: m.findings.filter((f) => !onlyAboutBeingAnAd(f.observation)),
      })),
    },
    site: report.site && {
      ...report.site,
      domain: report.site.domain.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase(),
      score: clampScore(report.site.score),
      summary: report.site.summary.trim(),
    },
    // Being an ad is never a flag on its own (the owner asked for this in December 2026).
    red_flags: report.red_flags
      .filter((f) => !onlyAboutBeingAnAd(f.description))
      .map((f) => {
        const short = lessViral((f.short ?? "").trim());
        return { ...f, description: lessViral(f.description), short: onlyAboutBeingAnAd(short) ? "" : short };
      }),
    sources: report.sources.filter((s) => s.url.trim() !== ""),
    green_flags: report.green_flags.map((g) => lessViral(g.trim())).filter((g) => g && !onlyAboutBeingAnAd(g)),
    background: {
      simple: report.background.simple.trim(),
      sections: report.background.sections.filter((s) => s.title.trim() && s.body.trim()),
    },
  };
}
