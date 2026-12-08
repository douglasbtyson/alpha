/**
 * Finds for a finished scoop's second child screen, looked up on their own, after the scoop (the
 * owner asked for both in December 2026):
 *
 *  - Similar Products, for something sold or promoted: first the scooped product itself on its
 *    maker's own website, then up to 8 similar products from other brands (5 more each time the
 *    reader taps Show More), each with its price, its page, and what the Compare Products table
 *    needs for its AI Value (see value.ts).
 *  - Trending Posts, for a post, article, or claim: 3-6 pages and social posts people are sharing
 *    now about the same story or topic.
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
import { aiValues } from "./value.js";
import { lessViral, titleWithoutViral } from "./wording.js";

type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

export type FindKind = "products" | "trending";

/** How many to find, and the searches each look-up may make. */
export const FIND_LIMITS = {
  /** Similar products in the first list: with the original and the two buttons, it fits on one iPhone screen. */
  firstProducts: 8,
  /** Similar products each Show More adds. */
  moreProducts: 5,
  /** The longest the list gets. */
  maxProducts: 33,
  minPosts: 3,
  maxPosts: 6,
  searches: { products: 5, more: 3, trending: 4 },
  maxTokens: 6000,
};

export interface FoundProduct {
  /** Brand and product, short: "COOFANDY Crew Neck Sweater". */
  name: string;
  brand: string;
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
  /** AI Value, 1-10, against the rest of the list (added when the list is sent; see value.ts). */
  ai_value?: number;
}

export interface ProductFinds {
  /** The scooped product on its maker's own site (or where it's sold), when it could be found. */
  original: FoundProduct | null;
  products: FoundProduct[];
  found_at: string;
  searches: string[];
  model: string;
}

export interface TrendingPost {
  /** Its headline, or what the post says, short. */
  title: string;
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
  posts: TrendingPost[];
  found_at: string;
  searches: string[];
  model: string;
}

const ProductInput = z.object({
  name: z.string().describe('Brand and product, short (under 40 characters), e.g. "COOFANDY Crew Neck Sweater", "Amazon Essentials Crewneck Sweater".'),
  brand: z.string().describe('The brand or maker, e.g. "COOFANDY".'),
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

const TrendingInput = z.object({
  posts: z
    .array(
      z.object({
        title: z.string().describe("Its headline, or what the post says, shortened if needed (under 80 characters)."),
        source: z.string().describe('Who posted it and where, short: "AP News", "r/weather on Reddit", "@NWS on X", "YouTube: WFLA News".'),
        what: z.string().describe("What it adds about the story, in about 10 words (under 70 characters)."),
        url: z.string().describe("Its page, exactly as it appeared in your search results."),
        kind: z.enum(["news", "social", "video", "forum", "blog", "other"]),
        posted: z.string().describe('When it was posted, as found ("2 days ago", "Dec 5"). "" if unknown.'),
        engagement: z.string().describe('How widely it is shared, as found ("12K likes", "3,400 comments"). "" if unknown. Never the word "viral".'),
      }),
    )
    .describe("The pages and posts, most relevant and most widely shared first."),
});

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

/** What to look for. `already` lists products shown so far (for Show More). */
export function findInstruction(kind: FindKind | "more", already: FoundProduct[] = []): string {
  if (kind === "trending") {
    return (
      `Find ${FIND_LIMITS.minPosts}-${FIND_LIMITS.maxPosts} pages and social posts that people are sharing now about the same story or topic as this material: ` +
      "recent news pages, and posts or threads on X, Reddit, TikTok, YouTube, Instagram, Facebook, or forums, that are widely shared or discussed. " +
      "Prefer the last few days, the most widely shared, and a mix of kinds (news and social). They can be about the same story, a closely related one, or the topic it's part of; they don't have to agree with the material. " +
      `Make up to ${FIND_LIMITS.searches.trending} searches, then call ${TRENDING_TOOL}.`
    );
  }
  if (kind === "more") {
    const shown = already.map((p) => `${p.name}${p.brand ? ` (${p.brand})` : ""}`).join("; ");
    return (
      `The reader asked for more similar products. Find ${FIND_LIMITS.moreProducts} more similar products, each from a different brand than the original and than every product already shown: ${shown}. ` +
      `For each: its own page, price, star rating and how many reviews if found, and your judgment of its quality. Make up to ${FIND_LIMITS.searches.more} searches, then call ${PRODUCTS_TOOL} with original: null and the new products in similar.`
    );
  }
  return (
    "First identify the exact product in the material (brand and model). Find it on its maker's own website (the brand's site, not a marketplace) when it has one, with its price there. " +
    `Then find up to ${FIND_LIMITS.firstProducts} (at least 3) similar products from other brands (never the same brand), the kind a careful shopper would compare it with: similar style, use, and price range, from well-known brands and reputable stores. ` +
    `For each: its own page, price, star rating and how many reviews if found, and your judgment of its quality. Make up to ${FIND_LIMITS.searches.products} searches, then call ${PRODUCTS_TOOL}.`
  );
}

/** The request for one look-up. */
export async function findParams(
  record: FindRecord,
  original: { buffer: Buffer; mimeType: string } | null,
  kind: FindKind | "more",
  config: Config,
  already: FoundProduct[] = [],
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
  const trending = kind === "trending";
  const model = config.findModel;
  return {
    model,
    max_tokens: FIND_LIMITS.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: config.findEffort },
    system: FINDS_SYSTEM,
    messages: [{ role: "user", content }],
    tools: [
      {
        type: "web_search_20260209",
        name: "web_search",
        max_uses: FIND_LIMITS.searches[kind === "more" ? "more" : kind],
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
  };
}

/**
 * The products Claude listed, checked: every link one the searches surfaced (else a shopping search),
 * none from the original's brand or already shown, no repeats.
 */
export function cleanProducts(input: unknown, ledger: UrlLedger, already: FoundProduct[] = [], limit: number = FIND_LIMITS.firstProducts): { original: FoundProduct | null; products: FoundProduct[] } {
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

/** The posts Claude listed, checked: only pages the searches surfaced, no repeats. */
export function cleanTrending(input: unknown, ledger: UrlLedger): TrendingPost[] {
  const parsed = TrendingInput.safeParse(input);
  if (!parsed.success) return [];
  const out: TrendingPost[] = [];
  for (const p of parsed.data.posts) {
    const url = (p.url ?? "").trim();
    if (!/^https?:\/\//i.test(url) || !ledger.has(url) || out.some((o) => o.url === url)) continue;
    const title = one(titleWithoutViral(lessViral(p.title)), 100);
    if (!title) continue;
    out.push({
      title,
      source: one(p.source, 50),
      what: one(lessViral(p.what), 90),
      url,
      site: siteOf(url),
      kind: p.kind,
      posted: one(p.posted, 30) || null,
      engagement: one(lessViral(p.engagement), 40) || null,
    });
    if (out.length >= FIND_LIMITS.maxPosts) break;
  }
  return out;
}

/** Finds similar products (the first list). */
export async function findProducts(params: MessageParams, streamer: Streamer, signal?: AbortSignal): Promise<ProductFinds> {
  const { input, ledger } = await runFind(params, PRODUCTS_TOOL, streamer, signal);
  const { original, products } = cleanProducts(input, ledger);
  return { original, products, found_at: new Date().toISOString(), searches: ledger.queries, model: params.model };
}

/** Finds more similar products (Show More), added after the ones already listed. */
export async function findMoreProducts(params: MessageParams, have: ProductFinds, streamer: Streamer, signal?: AbortSignal): Promise<ProductFinds> {
  const { input, ledger } = await runFind(params, PRODUCTS_TOOL, streamer, signal);
  const already = [...(have.original ? [have.original] : []), ...have.products];
  const room = Math.max(0, FIND_LIMITS.maxProducts - have.products.length);
  const { products } = cleanProducts({ ...(input as object), original: null }, ledger, already, Math.min(FIND_LIMITS.moreProducts, room));
  return { ...have, products: [...have.products, ...products], found_at: new Date().toISOString(), searches: [...have.searches, ...ledger.queries] };
}

/** Finds trending pages and posts. */
export async function findTrending(params: MessageParams, streamer: Streamer, signal?: AbortSignal): Promise<TrendingFinds> {
  const { input, ledger } = await runFind(params, TRENDING_TOOL, streamer, signal);
  return { posts: cleanTrending(input, ledger), found_at: new Date().toISOString(), searches: ledger.queries, model: params.model };
}

/** The list as the app gets it: every product with its AI Value against the rest. */
export function withValues(finds: ProductFinds): ProductFinds {
  const all = [...(finds.original ? [finds.original] : []), ...finds.products];
  const values = aiValues(all);
  const valued = all.map((p, i) => ({ ...p, ai_value: values[i]! }));
  return { ...finds, original: finds.original ? valued[0]! : null, products: finds.original ? valued.slice(1) : valued };
}

/** Sample finds in demo mode, so the screens can be tried without Claude. */
export function demoProducts(record: FindRecord, more = 0): ProductFinds {
  const name = record.report.product?.name || record.report.content.subject || "Crew Neck Sweater";
  const sample = (n: number, brand: string, price: number, rating: number, reviews: number, quality: number, why: string): FoundProduct => {
    const title = `${brand} ${n > 0 ? `Alternative ${n}` : name}`.slice(0, 60);
    return {
      name: title,
      brand,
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
    };
  };
  const brands = ["Northfield", "Harbor & Pine", "Altwell", "Kestrel", "Merriway", "Doverline", "Ashcombe", "Linden Row", "Brightloom", "Calder", "Oakhurst", "Wexley", "Fenmore"];
  const products = brands.slice(0, FIND_LIMITS.firstProducts + more * FIND_LIMITS.moreProducts).map((b, i) =>
    sample(i + 1, b, 24 + ((i * 17) % 60), 3.6 + ((i * 3) % 14) / 10, 40 + i * 230, 2 + (i % 4), "Sample product (demo mode)"),
  );
  return { original: sample(0, "Original Brand", 39.99, 4.2, 310, 3, "The scooped product (demo mode)"), products, found_at: new Date().toISOString(), searches: [], model: "demo" };
}

export function demoTrending(record: FindRecord): TrendingFinds {
  const topic = record.report.content.subject || "this story";
  const posts: TrendingPost[] = [
    { title: `What we know about ${topic}`, source: "Example News", what: "Sample post: a roundup of the facts so far (demo mode).", url: "https://example.com/news/roundup", site: "example.com", kind: "news", posted: "2 days ago", engagement: null },
    { title: `People are sharing ${topic} again`, source: "r/example on Reddit", what: "Sample thread: readers trace where it came from.", url: "https://example.com/r/example/thread", site: "example.com", kind: "forum", posted: "Yesterday", engagement: "1,200 comments" },
    { title: `${topic}: the video everyone's posting`, source: "@example on X", what: "Sample post: the clip with a fact-check reply.", url: "https://example.com/x/status/1", site: "example.com", kind: "social", posted: "5 hours ago", engagement: "8K likes" },
  ];
  return { posts, found_at: new Date().toISOString(), searches: [], model: "demo" };
}
