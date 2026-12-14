/**
 * Similar Products and Trending Posts, as the app shows them (the owner asked for both in December
 * 2026). The server looks them up after the review, the first time they're wanted, and keeps them
 * (GET /api/reports/:id/products, /trending; see src/analysis/finds.ts on the server):
 *
 *  - Similar Products: a table (the owner asked for it in place of the list in December 2026): the
 *    reviewed product on its maker's own site first, then similar products from other brands, five
 *    at a time, each its picture, "Brand: type", price, and AI Value, with a Show More button.
 *  - Trending Posts: 3-5 pages and social posts people are sharing, each about a different but similar story.
 *
 * The server finds the first five similar products when the review is done, and keeps five more
 * found ahead of the reader, so Show More is usually instant. Opening a finished review asks for its
 * finds (`prefetchFinds`), so they're ready by the time its child screen is tapped. What's been
 * found is kept here too, so reopening the screen is instant.
 */
import type { Client } from "./api";
import { linkOf, sellsSomething, siteName, type BriefLink } from "./tree";
import type { AnalysisRecord, FoundProduct, ProductFinds, TrendingFinds, TrendingPost } from "./types";

export type FindKind = "products" | "trending";

/** How many similar products show at first, and how many each Show More adds. */
export const BATCH = 5;
/** The longest the list gets (the server stops there too). */
export const MAX_PRODUCTS = 30;
/** The longest Trending Posts gets (the server stops there too). */
export const MAX_POSTS = 30;

/** What AI Value is, read out by VoiceOver on the table's AI Value heading (nothing shows under the table). */
export const AI_VALUE_NOTE =
  "AI Value is troonooz's 1–10 score for what you get for the price: quality and star ratings (weighted by how many reviews) count 60%, the price against the others here 40%.";

/** Which one a finished review's second child screen shows (as the server decides it). */
export function findKindOf(record: Pick<AnalysisRecord, "report">): FindKind | null {
  if (record.report.verdict.rating === "nothing_to_check") return null;
  return sellsSomething(record.report) ? "products" : "trending";
}

/** One row of the Similar Products table. */
export interface ProductRow {
  id: string;
  /** Its full name, for VoiceOver: "COOFANDY Crew Neck Sweater". */
  name: string;
  /** What the table shows: "COOFANDY: crew neck sweater" (the full name for lists found before types). */
  label: string;
  /** "$32.99", or "–" when its price wasn't found. */
  price: string;
  why: string;
  /** Its page (or a shopping search for it): tapping the row opens it. */
  link?: BriefLink;
  /** Its picture, from its own page; null shows its initial. */
  image: string | null;
  /** The brand's first letter, for a product without a picture. */
  initial: string;
  /** The reviewed product itself. */
  scooped: boolean;
  /** Where the reviewed product's page is ("acme.com"), when it was found. */
  where: string;
  /** 1-10, or null from a server that didn't send one. */
  value: number | null;
  /** The best AI Value in the list (ties: the first). */
  best: boolean;
}

const one = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function linkFor(p: FoundProduct): BriefLink | undefined {
  // A product whose own page didn't come up links to a shopping search for it.
  if (p.link === "search") return /^https?:\/\//i.test(p.url) ? { name: "shopping search", url: p.url } : undefined;
  return linkOf(p.url);
}

/** "Brand: type" ("Patagonia: winter jacket"), or its full name when it has no type. */
export function productLabel(p: Pick<FoundProduct, "name" | "brand" | "type">): string {
  const brand = one(p.brand);
  const type = one(p.type);
  return brand && type ? `${brand}: ${type}` : one(p.name);
}

/** The Similar Products table: the reviewed product first, then the similar ones. */
export function productRows(f: ProductFinds | null | undefined): ProductRow[] {
  if (!f) return [];
  const all = [...(f.original ? [{ p: f.original, scooped: true }] : []), ...f.products.map((p) => ({ p, scooped: false }))];
  const rows: ProductRow[] = all
    .filter(({ p }) => one(p.name))
    .map(({ p, scooped }, i) => ({
      id: `${scooped ? "scooped" : "p"}-${i}`,
      name: one(p.name),
      label: productLabel(p),
      price: one(p.price) || "–",
      why: one(p.why),
      link: linkFor(p),
      image: /^https:\/\//i.test(p.image ?? "") ? p.image! : null,
      initial: (one(p.brand) || one(p.name)).charAt(0).toUpperCase(),
      scooped,
      where: scooped && p.link === "page" ? p.site || siteName(p.url) : "",
      value: typeof p.ai_value === "number" && Number.isFinite(p.ai_value) ? Math.min(10, Math.max(1, Math.round(p.ai_value))) : null,
      best: false,
    }));
  let best = -1;
  rows.forEach((r, i) => {
    if (r.value !== null && (best < 0 || r.value > rows[best]!.value!)) best = i;
  });
  if (best >= 0 && rows.filter((r) => r.value === rows[best]!.value).length < rows.length) rows[best]!.best = true;
  return rows;
}

/** The small line under a row's name: "Reviewed · acme.com", "Best value". */
export function rowTag(r: Pick<ProductRow, "scooped" | "where" | "best">): string {
  return [r.scooped ? ["Reviewed", r.where].filter(Boolean).join(" · ") : "", r.best ? "Best value" : ""].filter(Boolean).join(" · ");
}

/** "8/10". */
export function valueText(v: number | null): string {
  return v === null ? "–" : `${v}/10`;
}

/** What a Show More button (Similar Products or Trending Posts) says, and whether it can add more. */
export function moreState(f: ProductFinds | TrendingFinds | null | undefined, loading: boolean, lastAdded: number | null): { label: string; enabled: boolean } {
  if (loading) return { label: "Finding more…", enabled: false };
  const n = !f ? 0 : "posts" in f ? f.posts.length : f.products.length;
  const max = f && "posts" in f ? MAX_POSTS : MAX_PRODUCTS;
  if (f?.more === false || n >= max || lastAdded === 0) return { label: "No more found", enabled: false };
  return { label: "Show More", enabled: Boolean(f) };
}

/**
 * One post of the Trending Posts feed (the owner asked for this layout in December 2026): its
 * headline, then who posted it, in two lines at most ("Shark photo is from 2011 — AP News"; the
 * owner asked for the headline first in December 2026), then under it when it was posted, what it
 * adds, and how widely it's shared. Who posted it shows only there.
 */
export interface TrendingItem {
  id: string;
  /** "AP News", "r/weather on Reddit"; the site's name when Claude gave none. */
  source: string;
  title: string;
  /** "2 days ago", when known. */
  posted: string;
  what: string;
  /** "12K likes", when known. */
  engagement: string;
  /** The line under the headline, all of it: "2 days ago · Traces it to 2011 · 12K shares". */
  sub: string;
  link?: BriefLink;
}

/** Who posted it, without the colon a source might end with, or repeat at the start or end of its headline. */
const sourceKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function trendingItems(f: TrendingFinds | null | undefined): TrendingItem[] {
  return (f?.posts ?? [])
    .filter((p: TrendingPost) => one(p.title) && /^https?:\/\//i.test(p.url))
    .map((p, i) => {
      const link = linkOf(p.url);
      const source = one(p.source).replace(/[\s:]+$/, "") || link?.name || "";
      // "Shark photo… - AP News — AP News" (or "AP News: Shark photo…") would name it twice: drop it from the headline.
      let title = one(p.title);
      const lead = /^([^:]{2,60}):\s+(.+)$/.exec(title);
      if (source && lead && sourceKey(lead[1]!) === sourceKey(source)) title = lead[2]!;
      const trail = /^(.+?)\s+[-–—|]\s+([^-–—|]{2,60})$/.exec(title);
      if (source && trail && sourceKey(trail[2]!) === sourceKey(source)) title = trail[1]!;
      const posted = one(p.posted);
      // No period before the " · " that follows it.
      const what = one(p.what).replace(/[.\s]+$/, "");
      const engagement = one(p.engagement);
      return { id: `t-${i}`, source, title, posted, what, engagement, sub: [posted, what, engagement].filter(Boolean).join(" · "), link };
    });
}

// What's been found this session, by review: reopening a screen shows it at once.
const found = new Map<string, ProductFinds | TrendingFinds>();
const key = (id: string, kind: FindKind) => `${id}:${kind}`;

export function remembered(id: string, kind: "products"): ProductFinds | null;
export function remembered(id: string, kind: "trending"): TrendingFinds | null;
export function remembered(id: string, kind: FindKind): ProductFinds | TrendingFinds | null {
  return found.get(key(id, kind)) ?? null;
}

export function remember(id: string, kind: FindKind, value: ProductFinds | TrendingFinds | null | undefined): void {
  if (value) found.set(key(id, kind), value);
}

// Loads under way in the background, by review, so each is asked for once.
const preloading = new Set<string>();

/**
 * A finished review was opened (or just finished): keep what it already has, or load it in the
 * background (the server starts finding it when the review is done), so its child screen shows the
 * list at once when tapped (the owner asked for this in December 2026). Similar Products are asked
 * for even when they're here, so the server finds the next five ahead for Show More. Never fails: a
 * server from before then just says no, and the screen asks again when tapped.
 */
export function prefetchFinds(client: Client | null, record: AnalysisRecord): void {
  remember(record.id, "products", record.products);
  remember(record.id, "trending", record.trending);
  const kind = findKindOf(record);
  if (!client || !kind || (kind === "trending" && found.has(key(record.id, kind)))) return;
  const k = key(record.id, kind);
  if (preloading.has(k)) return;
  preloading.add(k);
  const keep = (a: { products?: ProductFinds | null; trending?: TrendingFinds | null }) => {
    const value = kind === "products" ? a.products : a.trending;
    // A Show More tapped meanwhile has more: keep that.
    const have = found.get(k);
    if (value && (!have || foundCount(value) >= foundCount(have))) found.set(k, value);
    return value;
  };
  void (async () => {
    try {
      // Opening the review: the server answers at once, with the list if it's ready. "waiting" means
      // it won't look until the screen is tapped (TROONOOZ_FIND_EARLY is off).
      const first = await client.finds(record.id, kind, "view");
      if (keep(first) || first.status === "waiting") return;
      // Still being found: wait for it in the background.
      keep(await client.finds(record.id, kind, "preload"));
    } catch {
      // The screen asks again when tapped.
    } finally {
      preloading.delete(k);
    }
  })();
}

const foundCount = (f: ProductFinds | TrendingFinds) => ("posts" in f ? f.posts.length : f.products.length);

/** Similar Products or Trending Posts for a review: what's been found, or what the server finds (waiting for it). */
export async function loadFinds(client: Client, id: string, kind: "products"): Promise<ProductFinds | null>;
export async function loadFinds(client: Client, id: string, kind: "trending"): Promise<TrendingFinds | null>;
export async function loadFinds(client: Client, id: string, kind: FindKind): Promise<ProductFinds | TrendingFinds | null> {
  const have = found.get(key(id, kind));
  if (have) return have;
  const a = await client.finds(id, kind, "tap");
  const value = (kind === "products" ? a.products : a.trending) ?? null;
  remember(id, kind, value);
  return value;
}

/** Show More: the list with the next five (usually found ahead already). */
export async function loadMore(client: Client, id: string): Promise<ProductFinds | null> {
  const a = await client.moreProducts(id);
  remember(id, "products", a.products);
  return a.products ?? null;
}

/** Show More on Trending Posts: the list with the next five (usually found ahead already). */
export async function loadMorePosts(client: Client, id: string): Promise<TrendingFinds | null> {
  const a = await client.moreTrending(id);
  remember(id, "trending", a.trending);
  return a.trending ?? null;
}

/**
 * Trending Posts was opened with posts already here: ask the server again, which has the next five
 * found ahead for Show More (it only does that once the reader opens Trending Posts), and brings
 * whether Show More can add more. Never fails: the posts already here stay.
 */
export async function refreshPosts(client: Client, id: string): Promise<TrendingFinds | null> {
  try {
    const a = await client.finds(id, "trending", "tap");
    const have = found.get(key(id, "trending")) as TrendingFinds | undefined;
    // A Show More tapped meanwhile has more: keep that.
    if (!a.trending || (have && have.posts.length > a.trending.posts.length)) return null;
    remember(id, "trending", a.trending);
    return a.trending;
  } catch {
    return null;
  }
}

/** Forget what's been found (for tests). */
export function forgetFinds(): void {
  found.clear();
  preloading.clear();
}
