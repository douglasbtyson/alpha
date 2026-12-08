/**
 * Finds for a finished scoop's second child screen, looked up on their own, after the scoop (the
 * owner asked for both in December 2026):
 *
 *  - Similar Products, for something sold or promoted: first the scooped product itself on its
 *    maker's own website, then similar products from other brands, five at a time (the first five
 *    as soon as the scoop is done, and five more ahead of each Show More: see server/finds.ts),
 *    each with its brand, what kind of product it is, its price, its page and the picture its
 *    page names (thumbs.ts), and what the table needs for its AI Value (see value.ts).
 *  - Trending Posts, for a post, article, or claim: 3-5 pages and social posts people are sharing
 *    now, one about this same story and the rest about different but similar subjects (the owner
 *    asked for this in December 2026), then five more at a time on similar subjects (found ahead
 *    of each Show More once the reader opens Trending Posts).
 *
 * Claude searches the web a few times and lists what it found with a tool. A link is kept only when
 * the searches surfaced that very page, so nothing made up is shown: a product whose page didn't
 * come up links to a shopping search for it instead, and a post whose page didn't come up is left
 * out. A quick scoop has no time to search for these, so they're found separately, and kept with
 * the scoop once found.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { Config } from "../config.js";
import { supportsFallbacks } from "../knowledge/triage.js";
import { supportsFast, type Streamer } from "./analyzer.js";
import { UrlLedger } from "./grounding.js";
import { prepareImage } from "./images.js";
import type { FinalReport } from "./schema.js";
import { pageImages, type AddImages } from "./thumbs.js";
import { aiValues } from "./value.js";
import { lessViral, titleWithoutViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

export type FindKind = "products" | "trending";
/** A look-up: the first of a kind, or five more of it for Show More ("more" is more similar products). */
export type LookKind = FindKind | "more" | "more-trending";

/** How many to find, and the searches each look-up may make. */
export const FIND_LIMITS = {
  /** Similar products found at a time: the first five, then five more ahead of each Show More. */
  batch: 5,
  /** The longest the list gets. */
  maxProducts: 30,
  /**
   * The first Trending Posts look-up lists 3-5, so the first screen fits on the phone without
   * scrolling (the owner asked for this in December 2026); each Show More adds up to five
   * (`batch`), up to `maxPosts`.
   */
  minPosts: 3,
  firstPosts: 5,
  maxPosts: 30,
  /** The most Trending Posts from any one source (an outlet, a site, or an account), across the whole list. */
  perSource: 2,
  searches: { products: 5, more: 3, trending: 4, "more-trending": 3 },
  /** Room for the thinking higher effort brings (Similar Products run at high effort). */
  maxTokens: 16000,
};

export interface FoundProduct {
  /** Brand and product, short: "COOFANDY Crew Neck Sweater". */
  name: string;
  brand: string;
  /** What kind of product it is, without the brand, in a few lowercase words: "crew neck sweater". The table shows "Brand: type". */
  type?: string;
  /** The price as found: "$32.99". */
  price: string | null;
  price_value: number | null;
  currency: string | null;
  /** Its page, or a shopping search for it when its page didn't come up in the searches (`link`). */
  url: string;
  /** The site the link goes to, without "www.". */
  site: string;
  link: "page" | "search";
  /** Average star rating (0-5) and how many reviews it's from, when found. */
  rating: number | null;
  reviews: number | null;
  /** troonooz's judgment of its quality, 1-5. */
  quality: number | null;
  /** Why it's worth a look, in about 8 words. */
  why: string;
  /** The picture its own page names for itself (thumbs.ts), when it has one. */
  image?: string | null;
  /** AI Value, 1-10, against the rest of the list (added when the list is sent; see value.ts). */
  ai_value?: number;
}

export interface ProductFinds {
  /** The scooped product on its maker's own site (or where it's sold), when it could be found. */
  original: FoundProduct | null;
  /** Every similar product found so far, in order: the first `shown` are on the list, the rest are found ahead for Show More. */
  products: FoundProduct[];
  /** How many of `products` the reader has been shown (all of them when missing, as before batches). */
  shown?: number;
  /** A look-up for more found none new: Show More stops once the ones found ahead are shown. */
  exhausted?: boolean;
  found_at: string;
  searches: string[];
  model: string;
}

/** Similar Products as the app and website get them: the ones shown, each with its AI Value, and whether Show More can add more. */
export interface ProductView extends ProductFinds {
  shown: number;
  /** Found ahead and waiting for Show More. */
  ready: number;
  /** Show More can add more (found ahead, or more can be looked for). */
  more: boolean;
}

export interface TrendingPost {
  /** Its headline, or what the post says, short. */
  title: string;
  /** About this very story (at most one, first), or a different but similar subject (missing in lists found before December 2026's change). */
  about?: "same_story" | "related";
  /** Who posted it and where: "AP News", "r/weather on Reddit", "@NWS on X". */
  source: string;
  /** What it adds, in about 10 words. */
  what: string;
  url: string;
  site: string;
  kind: "news" | "social" | "video" | "forum" | "blog" | "other";
  /** When it was posted, as found ("2 days ago", "Dec 5"), when known. */
  posted: string | null;
  /** How widely it's shared, as found ("12K likes"), when known. */
  engagement: string | null;
}

export interface TrendingFinds {
  /** Every post found, in order: the first `shown` are on the list, the rest found ahead for Show More. */
  posts: TrendingPost[];
  /** How many the reader has been shown (all of them when missing, as in lists found before Show More). */
  shown?: number;
  /** A look-up for more found nothing new: Show More has nothing left to find. */
  exhausted?: boolean;
  /** Which rules the list was found under (`TRENDING_VERSION`); a list found under older ones is looked up again. */
  version?: number;
  found_at: string;
  searches: string[];
  model: string;
}

/**
 * The rules Trending Posts are found under. 2 (December 2026): 3-5 at first, one about this same
 * story and the rest about similar ones, at most two from any one source. A list found before
 * that (no version) is looked up again the next time it's wanted.
 */
export const TRENDING_VERSION = 2;

/** A scoop's Trending Posts, if they were found under the current rules. */
export function currentTrending(f: TrendingFinds | null | undefined): TrendingFinds | null {
  return f && (f.version ?? 1) >= TRENDING_VERSION ? f : null;
}

/** Trending Posts as the app gets them: only the ones shown so far, with what Show More can do. */
export interface TrendingView extends TrendingFinds {
  shown: number;
  /** Found ahead and waiting for Show More. */
  ready: number;
  /** Show More can add more (found ahead, or more can be looked for). */
  more: boolean;
}

const ProductInput = z.object({
  name: z.string().describe('Brand and product, short (under 40 characters), e.g. "COOFANDY Crew Neck Sweater", "Amazon Essentials Crewneck Sweater".'),
  brand: z.string().describe('The brand or maker, e.g. "COOFANDY".'),
  type: z
    .string()
    .describe('What kind of product it is, without the brand, in 1-3 lowercase words a shopper would say, e.g. "winter jacket", "henley shirt", "robot vacuum".'),
  price: z.string().describe('The price as your research found it, with its currency sign, e.g. "$32.99". "" if not found.'),
  price_value: z.number().nullable().describe("The price as a number (the lowest when it's a range), e.g. 32.99. null if not found."),
  currency: z.string().describe('ISO currency code, e.g. "USD". "" if not found.'),
  url: z.string().describe("The product's own page, exactly as it appeared in your search results. \"\" if none came up."),
  rating: z.number().nullable().describe("Average star rating out of 5 from the page or reviews you found. null if not found."),
  reviews: z.number().nullable().describe("How many reviews that rating is from. null if not found."),
  quality: z
    .number()
    .describe("Your judgment of its quality, an integer 1-5 (5 = excellent): materials, build, and the brand's reputation, from what your research found. 3 when you can't tell."),
  why: z.string().describe('Why it\'s worth a look, specific and concrete, in about 8 words (under 55 characters), e.g. "Merino wool, same slim fit, 4.6 stars".'),
});

const ProductsInput = z.object({
  original: ProductInput.nullable().describe(
    "The scooped product itself on its maker's (its brand's) own website, if the brand has one and your searches found the product there; else where it's sold. null if you couldn't identify it.",
  ),
  similar: z.array(ProductInput).describe("Similar products from other brands (never the original's brand), best matches first."),
});

const About = z
  .enum(["same_story", "related"])
  .describe('"same_story" for the one post about this very story; "related" for a post about a different but similar subject.');

const PostInput = z.object({
  title: z
    .string()
    .describe("Its headline, or what the post says, shortened if needed (under 60 characters): the app shows who posted it and the headline together in at most two lines."),
  about: About,
  source: z.string().describe('Who posted it and where, short: "AP News", "r/weather on Reddit", "@NWS on X", "WFLA News on YouTube". The app shows it before the headline, followed by a colon.'),
  what: z.string().describe("What it adds, in about 10 words (under 70 characters)."),
  url: z.string().describe("Its page, exactly as it appeared in your search results."),
  kind: z.enum(["news", "social", "video", "forum", "blog", "other"]),
  posted: z.string().describe('When it was posted, as found ("2 days ago", "Dec 5"). "" if unknown.'),
  engagement: z.string().describe('How widely it is shared, as found ("12K likes", "3,400 comments"). "" if unknown. Never the word "viral".'),
});

const TrendingInput = z.object({
  posts: z.array(PostInput).describe("The pages and posts: the one about this same story first, then the related ones, most widely shared first."),
});

/** The same, read leniently: a post Claude listed without saying what it's about counts as related. */
const TrendingRead = z.object({ posts: z.array(PostInput.extend({ about: About.optional() })) });

export const PRODUCTS_TOOL = "list_products";
export const TRENDING_TOOL = "list_trending_posts";

export const FINDS_SYSTEM = `You are troonooz's shopping and news researcher. troonooz checks whether things people see online (ads, stores, posts, articles, claims) can be trusted. A reader has just read troonooz's scoop of something and wants to see what else is out there. Search the web, then list what you found with the tool you're given.

Rules:
- Only list pages your searches actually surfaced, with their exact URLs. Never make up a page, a URL, a price, a rating, or a number. List fewer rather than guess.
- American English (color, analyze, gray). Short, concrete wording.
- Never use the word "viral": say how widely something is shared, if known, or "widely shared".
- Don't call the material a screenshot and don't name the device it was captured on.
- When you're done searching, call the tool once with everything. Don't write anything else.`;

/** The part of a stored scoop the look-ups read. */
export interface FindRecord {
  id: string;
  created_at: string;
  input: { text_excerpt: string; urls: string[]; page: { url: string; title: string } | null };
  report: FinalReport;
  products?: ProductFinds | null;
  trending?: TrendingFinds | null;
}

/** What was scooped, for Claude: the title, what it shows, and what the scoop said about the product and seller. */
export function findContext(record: FindRecord): string {
  const r = record.report;
  const context = {
    title: r.content.subject || undefined,
    kind: r.content.type,
    seen_on: r.content.platform || undefined,
    posted_by: r.content.author || undefined,
    posted: r.content.published || undefined,
    what_it_shows: r.content.description,
    text_from_the_material: record.input.text_excerpt || undefined,
    links_in_the_material: record.input.urls.length ? record.input.urls : undefined,
    page: record.input.page ?? undefined,
    product: r.product ? { name: r.product.name, rating: r.product.rating, summary: r.product.summary } : undefined,
    seller: r.vendor ? { name: r.vendor.name, website: r.vendor.website, rating: r.vendor.rating, offer: r.vendor.offer_assessment } : undefined,
    verdict: { tag: r.verdict.tag || undefined, headline: r.verdict.headline },
    claims: r.news?.claims.map((c) => c.claim).slice(0, 5),
    scooped_at: record.created_at,
  };
  return `Here is what the reader scooped, and what troonooz found.\n\n<scoop>\n${JSON.stringify(context, null, 1)}\n</scoop>`;
}

/** What to look for. `already` lists what's been found so far (for Show More): products, or posts. */
export function findInstruction(kind: LookKind, already: FoundProduct[] | TrendingPost[] = []): string {
  if (kind === "more-trending") {
    const listed = (already as TrendingPost[]).map((p) => `${p.source ? `${p.source}: ` : ""}${p.title} (${p.url})`).join("; ");
    return (
      `The reader wants more. Find ${FIND_LIMITS.batch} more pages and social posts that people are sharing now about different but similar subjects (related stories, the same kind of claim, scam, or event elsewhere, or the wider topic it's part of), not this same story, and different from the ones already listed: ${listed}. ` +
      "Recent news pages, and posts or threads on X, Reddit, TikTok, YouTube, Instagram, Facebook, or forums, that are widely shared or discussed; a mix of kinds, the most widely shared first. Mark each related. " +
      `At most ${FIND_LIMITS.perSource} from any one source (outlet, site, or account), counting the ones already listed. ` +
      `Make up to ${FIND_LIMITS.searches["more-trending"]} searches, then call ${TRENDING_TOOL} with only the new ones.`
    );
  }
  if (kind === "trending") {
    return (
      `Find ${FIND_LIMITS.minPosts}-${FIND_LIMITS.firstPosts} pages and social posts that people are sharing now: exactly one about this same story (the most widely shared or most useful one, marked same_story, listed first), ` +
      "and the rest about different but similar subjects (related stories, the same kind of claim, scam, or event elsewhere, or the wider topic it's part of), not this same story, each marked related. " +
      "Recent news pages, and posts or threads on X, Reddit, TikTok, YouTube, Instagram, Facebook, or forums, that are widely shared or discussed. Prefer the last few days, the most widely shared, and a mix of kinds (news and social); they don't have to agree with the material. " +
      `At most ${FIND_LIMITS.perSource} from any one source (outlet, site, or account). ` +
      `Make up to ${FIND_LIMITS.searches.trending} searches, then call ${TRENDING_TOOL}.`
    );
  }
  if (kind === "more") {
    const shown = (already as FoundProduct[]).map((p) => `${p.name}${p.brand ? ` (${p.brand})` : ""}`).join("; ");
    return (
      `The reader wants more similar products. Find ${FIND_LIMITS.batch} more similar products, each from a different brand than the original and than every product already listed: ${shown}. ` +
      `The best matches left: the same kind of product, similar style, use and price range, from well-known brands and reputable stores. ` +
      `For each: its brand, what kind of product it is, its own page, price, star rating and how many reviews if found, and your judgment of its quality. Make up to ${FIND_LIMITS.searches.more} searches, then call ${PRODUCTS_TOOL} with original: null and the new products in similar.`
    );
  }
  return (
    "First identify the exact product in the material (brand and model). Find it on its maker's own website (the brand's site, not a marketplace) when it has one, with its price there. " +
    `Then find the ${FIND_LIMITS.batch} best similar products from other brands (at least 3; never the same brand), the kind a careful shopper would compare it with: the same kind of product, similar style, use, and price range, from well-known brands and reputable stores. ` +
    `For each: its brand, what kind of product it is, its own page, price, star rating and how many reviews if found, and your judgment of its quality. Make up to ${FIND_LIMITS.searches.products} searches, then call ${PRODUCTS_TOOL}.`
  );
}

/** The request for one look-up. */
export async function findParams(
  record: FindRecord,
  original: { buffer: Buffer; mimeType: string } | null,
  kind: LookKind,
  config: Config,
  already: FoundProduct[] | TrendingPost[] = [],
): Promise<MessageParams> {
  const content: ContentBlock[] = [];
  if (original) {
    try {
      const { blocks } = await prepareImage(original.buffer, { maxPixels: config.quickImagePixels });
      for (const b of blocks) content.push({ type: "image", source: { type: "base64", media_type: b.mediaType, data: b.data.toString("base64") } });
    } catch {
      // The scoop's words are enough to go on.
    }
  }
  content.push({ type: "text", text: findContext(record) }, { type: "text", text: findInstruction(kind, already) });
  const trending = kind === "trending" || kind === "more-trending";
  const model = config.findModel;
  return {
    model,
    max_tokens: FIND_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    // Similar Products think harder than Trending Posts (the owner asked for this in December 2026).
    output_config: { effort: trending ? config.findEffort : config.productsEffort },
    system: FINDS_SYSTEM,
    messages: [{ role: "user", content }],
    tools: [
      {
        type: "web_search_20260209",
        name: "web_search",
        max_uses: FIND_LIMITS.searches[kind],
        allowed_callers: ["direct"],
      },
      {
        name: trending ? TRENDING_TOOL : PRODUCTS_TOOL,
        description: trending ? "List the trending pages and posts you found. Call once, at the end." : "List the products you found. Call once, at the end.",
        input_schema: betaZodOutputFormat(trending ? TrendingInput : ProductsInput).schema as Anthropic.Beta.BetaTool.InputSchema,
      },
    ],
    ...(config.fallbacks && supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    ...(config.fastMode && supportsFast(model) ? { speed: "fast" as const } : {}),
  } as MessageParams;
}

/** Runs a look-up: searches, then the tool call with what was found (asked for once more if Claude stops without it). */
async function runFind(params: MessageParams, tool: string, streamer: Streamer, signal?: AbortSignal): Promise<{ input: unknown; ledger: UrlLedger }> {
  const ledger = new UrlLedger();
  let p = params;
  let nudged = false;
  for (let turn = 0; turn < 5; turn++) {
    const msg = await streamer(p, {}, signal);
    ledger.collect(msg.content);
    const call = msg.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === tool);
    if (call) return { input: call.input, ledger };
    const assistant = { role: "assistant" as const, content: msg.content as ContentBlock[] };
    if (msg.stop_reason === "pause_turn") {
      // A long search turn paused: send it back as it is to let Claude finish.
      p = { ...p, messages: [...p.messages, assistant] };
      continue;
    }
    if (nudged) break;
    nudged = true;
    p = { ...p, messages: [...p.messages, assistant, { role: "user", content: `Now call ${tool} with what you found.` }] };
  }
  throw new Error("troonooz couldn't list what it found. Try again in a moment.");
}

const one = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
const brandKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A shopping search for a product whose own page didn't come up in the searches. */
export function shoppingSearch(name: string, brand: string): string {
  const q = name.toLowerCase().includes(brand.toLowerCase()) ? name : `${brand} ${name}`;
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q.trim())}`;
}

function product(raw: z.infer<typeof ProductInput>, ledger: UrlLedger): FoundProduct | null {
  const name = one(lessViral(raw.name ?? ""), 60);
  if (!name) return null;
  const brand = one(raw.brand ?? "", 40);
  // The type without the brand, in case Claude put it in anyway ("Acme sweater" → "sweater").
  const rawType = one(raw.type ?? "", 60);
  const type = one(brand && rawType.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? rawType.slice(brand.length) : rawType, 40);
  const page = /^https?:\/\//i.test(raw.url ?? "") && ledger.has(raw.url) ? raw.url.trim() : null;
  const url = page ?? shoppingSearch(name, brand);
  const finite = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n : null);
  const price = finite(raw.price_value);
  const rating = finite(raw.rating);
  const reviews = finite(raw.reviews);
  const quality = finite(raw.quality);
  return {
    name,
    brand,
    type,
    price: (raw.price ?? "").trim() || null,
    price_value: price !== null && price > 0 ? price : null,
    currency: (raw.currency ?? "").trim().toUpperCase() || null,
    url,
    site: siteOf(url),
    link: page ? "page" : "search",
    rating: rating !== null && rating > 0 && rating <= 5 ? Math.round(rating * 10) / 10 : null,
    reviews: reviews !== null && reviews >= 0 ? Math.round(reviews) : null,
    quality: quality !== null ? Math.min(5, Math.max(1, Math.round(quality))) : null,
    why: one(lessViral(raw.why ?? ""), 80),
    image: null,
  };
}

/**
 * The products Claude listed, checked: every link one the searches surfaced (else a shopping search),
 * none from the original's brand or already shown, no repeats.
 */
export function cleanProducts(input: unknown, ledger: UrlLedger, already: FoundProduct[] = [], limit: number = FIND_LIMITS.batch): { original: FoundProduct | null; products: FoundProduct[] } {
  const parsed = ProductsInput.safeParse(input);
  const raw = parsed.success ? parsed.data : { original: null, similar: Array.isArray((input as { similar?: unknown })?.similar) ? ((input as { similar: unknown[] }).similar as z.infer<typeof ProductInput>[]) : [] };
  const original = raw.original ? product(raw.original, ledger) : null;
  const firstBrand = brandKey(original?.brand ?? already[0]?.brand ?? "");
  const seen = new Set(already.flatMap((p) => [brandKey(p.brand), brandKey(p.name), p.link === "page" ? p.url : ""]).filter(Boolean));
  if (original) for (const k of [brandKey(original.name), original.link === "page" ? original.url : ""]) if (k) seen.add(k);
  const products: FoundProduct[] = [];
  for (const r of raw.similar ?? []) {
    let p: FoundProduct | null = null;
    try {
      p = product(r, ledger);
    } catch {
      p = null;
    }
    if (!p) continue;
    const b = brandKey(p.brand);
    if (firstBrand && b === firstBrand) continue;
    if (seen.has(brandKey(p.name)) || (p.link === "page" && seen.has(p.url))) continue;
    seen.add(brandKey(p.name));
    if (p.link === "page") seen.add(p.url);
    products.push(p);
    if (products.length >= limit) break;
  }
  return { original, products };
}

/** Big platforms where each account is its own source ("@NWS on X" and "@AP on X" are two). */
const PLATFORMS = /(^|\.)(x\.com|twitter\.com|reddit\.com|tiktok\.com|youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.com|threads\.net|threads\.com|bsky\.app|linkedin\.com)$/;

/** A site without its subdomains: "edition.cnn.com" → "cnn.com", "news.bbc.co.uk" → "bbc.co.uk". */
function baseSite(site: string): string {
  const parts = site.toLowerCase().split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const tld = parts[parts.length - 1]!;
  const second = parts[parts.length - 2]!;
  return parts.slice(tld.length === 2 && second.length <= 3 ? -3 : -2).join(".");
}

/**
 * What makes two posts come from the same source: the same name ("AP News"), or, off the big
 * platforms, the same site ("apnews.com"). On X, Reddit, TikTok and the like, each account counts
 * on its own.
 */
export function sourceKeys(p: Partial<Pick<TrendingPost, "source" | "site">>): string[] {
  const name = (p.source ?? "")
    .toLowerCase()
    .replace(/\s+on\s+(x|twitter|reddit|tiktok|youtube|instagram|facebook|threads|bluesky|linkedin)$/, "")
    .replace(/[^a-z0-9@/]/g, "");
  const keys = name ? [`name:${name}`] : [];
  const site = baseSite(p.site ?? "");
  if (site && !PLATFORMS.test(site)) keys.push(`site:${site}`);
  return keys;
}

/**
 * The posts Claude listed, checked: only pages the searches surfaced, none already found (`already`),
 * no repeats, at most one about this same story, first, and at most two from any one source
 * (`perSource`, counting the ones already found). Only the first look-up (nothing found yet) keeps
 * one about the same story: the ones for Show More are all about similar subjects.
 */
export function cleanTrending(input: unknown, ledger: UrlLedger, already: TrendingPost[] = [], limit: number = FIND_LIMITS.firstPosts): TrendingPost[] {
  const parsed = TrendingRead.safeParse(input);
  if (!parsed.success) return [];
  const out: TrendingPost[] = [];
  const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const known = [...already];
  let sameStory = already.length > 0;
  const perSource = new Map<string, number>();
  const count = (p: Pick<TrendingPost, "source" | "site">) => {
    for (const k of sourceKeys(p)) perSource.set(k, (perSource.get(k) ?? 0) + 1);
  };
  const full = (p: Pick<TrendingPost, "source" | "site">) => sourceKeys(p).some((k) => (perSource.get(k) ?? 0) >= FIND_LIMITS.perSource);
  already.forEach(count);
  // The one about this same story first, then the related ones as listed.
  const posts = [...parsed.data.posts].sort((a, b) => Number(b.about === "same_story") - Number(a.about === "same_story"));
  for (const p of posts) {
    if (p.about === "same_story" && sameStory) continue;
    const url = (p.url ?? "").trim();
    if (!/^https?:\/\//i.test(url) || !ledger.has(url) || known.some((o) => o.url === url)) continue;
    const title = one(titleWithoutViral(lessViral(p.title)), 100);
    if (!title || known.some((o) => titleKey(o.title) === titleKey(title))) continue;
    const from = { source: one(p.source, 50), site: siteOf(url) };
    if (full(from)) continue;
    if (p.about === "same_story") sameStory = true;
    count(from);
    out.push({
      title,
      about: p.about === "same_story" ? "same_story" : "related",
      source: from.source,
      what: one(lessViral(p.what), 90),
      url,
      site: from.site,
      kind: p.kind,
      posted: one(p.posted, 30) || null,
      engagement: one(lessViral(p.engagement), 40) || null,
    });
    known.push(out[out.length - 1]!);
    if (out.length >= limit) break;
  }
  return out;
}

interface FindOptions {
  signal?: AbortSignal;
  /** Adds each product's picture (thumbs.ts; tests pass noImages). */
  images?: AddImages;
}

/** Finds the scooped product on its maker's site and the first five similar products, each with its picture. */
export async function findProducts(params: MessageParams, streamer: Streamer, opts: FindOptions = {}): Promise<ProductFinds> {
  const { input, ledger } = await runFind(params, PRODUCTS_TOOL, streamer, opts.signal);
  const { original, products } = cleanProducts(input, ledger);
  const pictured = await (opts.images ?? pageImages)([...(original ? [original] : []), ...products], opts.signal);
  return {
    original: original ? pictured[0]! : null,
    products: original ? pictured.slice(1) : pictured,
    shown: products.length,
    found_at: new Date().toISOString(),
    searches: ledger.queries,
    model: params.model,
  };
}

/** Finds the next five similar products, from brands not listed yet (`have`), each with its picture. */
export async function findMoreProducts(params: MessageParams, have: ProductFinds, streamer: Streamer, opts: FindOptions = {}): Promise<{ products: FoundProduct[]; searches: string[] }> {
  const { input, ledger } = await runFind(params, PRODUCTS_TOOL, streamer, opts.signal);
  const already = [...(have.original ? [have.original] : []), ...have.products];
  const room = Math.max(0, FIND_LIMITS.maxProducts - have.products.length);
  const { products } = cleanProducts({ ...(input as object), original: null }, ledger, already, Math.min(FIND_LIMITS.batch, room));
  return { products: await (opts.images ?? pageImages)(products, opts.signal), searches: ledger.queries };
}

/** How many have been found: similar products, or trending posts. */
export function foundOf(f: ProductFinds | TrendingFinds): number {
  return "posts" in f ? f.posts.length : f.products.length;
}

/** The longest the list gets. */
export function capOf(f: ProductFinds | TrendingFinds): number {
  return "posts" in f ? FIND_LIMITS.maxPosts : FIND_LIMITS.maxProducts;
}

/** How many similar products (or trending posts) the reader has been shown. */
export function shownOf(f: ProductFinds | TrendingFinds): number {
  const n = typeof f.shown === "number" && Number.isFinite(f.shown) ? f.shown : foundOf(f);
  return Math.max(0, Math.min(foundOf(f), n));
}

/** Whether to look for more now: fewer than a batch is found ahead of what's shown, and more may turn up. */
export function wantsMore(f: ProductFinds | TrendingFinds): boolean {
  return !f.exhausted && foundOf(f) < Math.min(shownOf(f) + FIND_LIMITS.batch, capOf(f));
}

/** The list as the app and website get it: the products shown so far, each with its AI Value against the rest. */
export function productView(f: ProductFinds): ProductView {
  const shown = shownOf(f);
  const valued = withValues({ ...f, products: f.products.slice(0, shown) });
  const ready = f.products.length - shown;
  return { ...valued, shown, ready, more: shown < FIND_LIMITS.maxProducts && (ready > 0 || !f.exhausted) };
}

/** Finds the first trending pages and posts (3-5). */
export async function findTrending(params: MessageParams, streamer: Streamer, signal?: AbortSignal): Promise<TrendingFinds> {
  const { input, ledger } = await runFind(params, TRENDING_TOOL, streamer, signal);
  const posts = cleanTrending(input, ledger);
  return { posts, shown: posts.length, version: TRENDING_VERSION, found_at: new Date().toISOString(), searches: ledger.queries, model: params.model };
}

/** Finds up to five more trending pages and posts, none of them found before (`have`). */
export async function findMoreTrending(params: MessageParams, have: TrendingFinds, streamer: Streamer, signal?: AbortSignal): Promise<{ posts: TrendingPost[]; searches: string[] }> {
  const { input, ledger } = await runFind(params, TRENDING_TOOL, streamer, signal);
  const room = Math.max(0, FIND_LIMITS.maxPosts - have.posts.length);
  return { posts: cleanTrending(input, ledger, have.posts, Math.min(FIND_LIMITS.batch, room)), searches: ledger.queries };
}

/** Trending Posts as the app and website get them: the posts shown so far, and whether Show More can add more. */
export function trendingView(f: TrendingFinds): TrendingView {
  const shown = shownOf(f);
  const ready = f.posts.length - shown;
  return { ...f, posts: f.posts.slice(0, shown), shown, ready, more: shown < FIND_LIMITS.maxPosts && (ready > 0 || !f.exhausted) };
}

/** The list as the app gets it: every product with its AI Value against the rest. */
export function withValues(finds: ProductFinds): ProductFinds {
  const all = [...(finds.original ? [finds.original] : []), ...finds.products];
  const values = aiValues(all);
  const valued = all.map((p, i) => ({ ...p, ai_value: values[i]! }));
  return { ...finds, original: finds.original ? valued[0]! : null, products: finds.original ? valued.slice(1) : valued };
}

const DEMO_BRANDS = ["Northfield", "Harbor & Pine", "Altwell", "Kestrel", "Merriway", "Doverline", "Ashcombe", "Linden Row", "Brightloom", "Calder", "Oakhurst", "Wexley", "Fenmore", "Halcyon", "Ridgeway"];
const DEMO_TYPES = ["crew neck sweater", "henley shirt", "quarter-zip pullover", "cardigan", "merino sweater"];

function demoProduct(n: number, name: string, brand: string, price: number, rating: number, reviews: number, quality: number, why: string): FoundProduct {
  const title = `${brand} ${n > 0 ? `Alternative ${n}` : name}`.slice(0, 60);
  return {
    name: title,
    brand,
    type: DEMO_TYPES[n % DEMO_TYPES.length],
    price: `$${price.toFixed(2)}`,
    price_value: price,
    currency: "USD",
    url: shoppingSearch(title, brand),
    site: "google.com",
    link: "search",
    rating,
    reviews,
    quality,
    why,
    image: null,
  };
}

/** Sample similar products in demo mode, `count` of them after the first `from`. */
function demoSimilar(name: string, from: number, count: number): FoundProduct[] {
  const out: FoundProduct[] = [];
  for (let i = from; i < Math.min(from + count, FIND_LIMITS.maxProducts); i++) {
    const brand = DEMO_BRANDS[i] ?? `Sample Brand ${i + 1}`;
    out.push(demoProduct(i + 1, name, brand, 24 + ((i * 17) % 60), 3.6 + ((i * 3) % 14) / 10, 40 + i * 230, 2 + (i % 4), "Sample product (demo mode)"));
  }
  return out;
}

const demoName = (record: FindRecord) => record.report.product?.name || record.report.content.subject || "Crew Neck Sweater";

/** Sample finds in demo mode, so the screens can be tried without Claude: the scooped product and the first five. */
export function demoProducts(record: FindRecord): ProductFinds {
  const name = demoName(record);
  const products = demoSimilar(name, 0, FIND_LIMITS.batch);
  return { original: demoProduct(0, name, "Original Brand", 39.99, 4.2, 310, 3, "The scooped product (demo mode)"), products, shown: products.length, found_at: new Date().toISOString(), searches: [], model: "demo" };
}

/** The next five sample products in demo mode, after the ones found so far. */
export function demoMoreProducts(record: FindRecord, have: ProductFinds): FoundProduct[] {
  return demoSimilar(demoName(record), have.products.length, FIND_LIMITS.batch);
}

export function demoTrending(record: FindRecord): TrendingFinds {
  const topic = record.report.content.subject || "this story";
  // One about this same story, the rest about similar subjects.
  const posts: TrendingPost[] = [
    { title: `What we know about ${topic}`, about: "same_story", source: "Example News", what: "Sample post: a roundup of the facts so far (demo mode).", url: "https://example.com/news/roundup", site: "example.com", kind: "news", posted: "2 days ago", engagement: null },
    { title: "Another storm photo that fooled thousands", about: "related", source: "r/example on Reddit", what: "Sample thread: a similar story from last year (demo mode).", url: "https://example.com/r/example/thread", site: "example.com", kind: "forum", posted: "Yesterday", engagement: "1,200 comments" },
    { title: "How to spot a recycled disaster photo", about: "related", source: "@example on X", what: "Sample post: tips on a related topic (demo mode).", url: "https://example.com/x/status/1", site: "example.com", kind: "social", posted: "5 hours ago", engagement: "8K likes" },
    { title: "Fake flood photos spread during last year's hurricane", about: "related", source: "Example Fact Check", what: "Sample article: a similar hoax, debunked (demo mode).", url: "https://example.org/fact-check/flood-photos", site: "example.org", kind: "news", posted: "Dec 1", engagement: "4,500 shares" },
  ];
  return { posts, shown: posts.length, version: TRENDING_VERSION, found_at: new Date().toISOString(), searches: [], model: "demo" };
}

const DEMO_SOURCES = ["Example Daily", "r/askexample on Reddit", "@examplefacts on X", "Example Report on YouTube", "Example Wire", "@examplenews on TikTok"];

/** The next five sample posts in demo mode, after the ones found so far. */
export function demoMoreTrending(_record: FindRecord, have: TrendingFinds): TrendingPost[] {
  const out: TrendingPost[] = [];
  for (let i = have.posts.length; i < Math.min(have.posts.length + FIND_LIMITS.batch, FIND_LIMITS.maxPosts); i++) {
    out.push({
      title: `A similar story people are sharing (sample ${i + 1})`,
      about: "related",
      source: DEMO_SOURCES[i % DEMO_SOURCES.length]!,
      what: "Sample post: a related subject (demo mode).",
      url: `https://example.com/more/${i + 1}`,
      site: "example.com",
      kind: i % 2 ? "social" : "news",
      posted: `${i} days ago`,
      engagement: i % 3 ? `${i * 300} likes` : null,
    });
  }
  return out;
}
