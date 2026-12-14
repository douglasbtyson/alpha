/**
 * Runs the look-ups for a finished review's Similar Products and Trending Posts (see
 * analysis/finds.ts) and keeps what they found with the review, so each is found once. A look-up
 * already running is shared: a tap on the child screen while one runs waits for that same one
 * instead of starting another.
 *
 * Similar Products are found five at a time, always one batch ahead of the reader (the owner asked
 * for this in December 2026): the first five as soon as the review is done (`find`, started by the
 * review itself), the next five when the review is opened or Similar Products is tapped (`ahead`),
 * and each Show More shows the five found ahead and starts finding the five after them (`more`).
 * Trending Posts work the same way once the reader opens them (the owner asked for Show More there
 * too in December 2026): the first 3-5 are found when the review is opened, and five more ahead of
 * each Show More from when Trending Posts is tapped, not before, so a review nobody reads further
 * costs no more. With TROONOOZ_FIND_EARLY off, nothing is found ahead: each is found when tapped.
 */
import type { Config } from "../config.js";
import type { Streamer } from "../analysis/analyzer.js";
import {
  capOf,
  currentTrending,
  demoMoreProducts,
  demoMoreTrending,
  demoProducts,
  demoTrending,
  findMoreProducts,
  findMoreTrending,
  findParams,
  findProducts,
  findTrending,
  FIND_LIMITS,
  foundOf,
  shownOf,
  wantsMore,
  type FindKind,
  type FoundProduct,
  type ProductFinds,
  type TrendingFinds,
  type TrendingPost,
} from "../analysis/finds.js";
import { sellsSomething } from "../analysis/schema.js";
import type { AddImages } from "../analysis/thumbs.js";
import type { AnalysisRecord, ReportStore } from "./store.js";

export interface FinderDeps {
  config: Config;
  store: ReportStore;
  streamer: Streamer | null;
  log: (message: string) => void;
  /** Adds each product's picture (defaults to reading each product page's preview picture). */
  images?: AddImages;
}

/** Which one a finished review's second child screen shows; none for a review with nothing to verify. */
export function findKindOf(rec: Pick<AnalysisRecord, "report">): FindKind | null {
  if (rec.report.verdict.rating === "nothing_to_check") return null;
  return sellsSomething(rec.report) ? "products" : "trending";
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const sameProduct = (a: FoundProduct, b: FoundProduct) => a.name.toLowerCase() === b.name.toLowerCase() || (a.link === "page" && a.url === b.url);
const samePost = (a: TrendingPost, b: TrendingPost) => a.url === b.url || a.title.toLowerCase() === b.title.toLowerCase();
/** The key of a look-up for more: "more" for similar products (as before), "more-trending" for posts. */
const moreOf = (kind: FindKind) => (kind === "products" ? "more" : "more-trending");

export class Finder {
  private running = new Map<string, Promise<AnalysisRecord>>();

  constructor(private deps: FinderDeps) {}

  /** Whether one is being found now. */
  isFinding(id: string, kind: FindKind | "more" | "more-trending"): boolean {
    return this.running.has(`${id}:${kind}`);
  }

  /** What's been found already, if anything. */
  stored(rec: AnalysisRecord, kind: FindKind): ProductFinds | TrendingFinds | null {
    // Trending Posts found under older rules are looked up again (TRENDING_VERSION).
    return (kind === "products" ? rec.products : currentTrending(rec.trending)) ?? null;
  }

  /** Whether this server can find them for this review (Claude is set up, or it's demo mode). */
  canFind(rec: AnalysisRecord): boolean {
    return Boolean(this.deps.streamer || this.deps.config.demo || rec.demo);
  }

  /** Finds Similar Products (the reviewed product and the first five) or Trending Posts for a review, or returns them if found before, and keeps them. */
  async find(rec: AnalysisRecord, kind: FindKind, signal?: AbortSignal): Promise<AnalysisRecord> {
    if (this.stored(rec, kind)) return rec;
    return this.once(`${rec.id}:${kind}`, async () => {
      const fresh = (await this.deps.store.get(rec.id)) ?? rec;
      if (this.stored(fresh, kind)) return fresh;
      const found = await this.look(fresh, kind, signal);
      const saved = await this.deps.store.update(rec.id, (r) => {
        if (kind === "products") r.products = found as ProductFinds;
        else r.trending = found as TrendingFinds;
      });
      return saved ?? fresh;
    });
  }

  /**
   * Starts finding the next five similar products (or trending posts) in the background, so the
   * next Show More shows them at once: the list stays one batch ahead of the reader. Finds the
   * first ones first if they aren't there yet. Does nothing when finding ahead is off, or five are
   * already waiting.
   */
  ahead(rec: AnalysisRecord, kind: FindKind = "products"): void {
    if (!this.deps.config.findEarly || !this.canFind(rec)) return;
    void this.find(rec, kind)
      .then((r) => {
        const f = this.stored(r, kind);
        return f && wantsMore(f) ? this.fetchMore(r, kind) : r;
      })
      .catch((err) => this.deps.log(`[troonooz] ${rec.id} finding ${kind === "products" ? "similar products" : "trending posts"} ahead failed: ${(err as Error).message}`));
  }

  /**
   * Show More: shows the next five, found ahead when they could be (else it waits while they're
   * found), and starts finding the five after them.
   */
  async more(rec: AnalysisRecord, kind: FindKind = "products", signal?: AbortSignal): Promise<AnalysisRecord> {
    let r = await this.find(rec, kind, signal);
    let f = this.stored((await this.deps.store.get(rec.id)) ?? r, kind) ?? this.stored(r, kind)!;
    const waiting = foundOf(f) - shownOf(f);
    // Wait when none are waiting, or when a look-up is already bringing a whole batch.
    if (wantsMore(f) && (waiting === 0 || this.isFinding(rec.id, moreOf(kind)))) {
      r = await this.fetchMore(r, kind, signal);
      f = this.stored(r, kind) ?? f;
    }
    const shown = shownOf(f);
    const next = Math.min(foundOf(f), shown + FIND_LIMITS.batch, capOf(f));
    if (next > shown) {
      r =
        (await this.deps.store.update(rec.id, (x) => {
          const g = this.stored(x, kind);
          if (g) g.shown = Math.max(shownOf(g), next);
        })) ?? r;
    }
    this.ahead(r, kind);
    return r;
  }

  /** Finds five more similar products (or trending posts) after the ones found so far, and adds them to the list (not shown yet). */
  private fetchMore(rec: AnalysisRecord, kind: FindKind, signal?: AbortSignal): Promise<AnalysisRecord> {
    return this.once(`${rec.id}:${moreOf(kind)}`, async () => {
      const fresh = (await this.deps.store.get(rec.id)) ?? rec;
      const have = this.stored(fresh, kind);
      if (!have || !wantsMore(have)) return fresh;
      const saved = kind === "products" ? await this.moreProducts(fresh, have as ProductFinds, signal) : await this.morePosts(fresh, have as TrendingFinds, signal);
      return saved ?? fresh;
    });
  }

  private async moreProducts(rec: AnalysisRecord, have: ProductFinds, signal?: AbortSignal): Promise<AnalysisRecord | null> {
    const started = Date.now();
    let added: FoundProduct[];
    let searches: string[] = [];
    if (this.deps.config.demo || rec.demo) {
      added = demoMoreProducts(rec, have);
    } else {
      const streamer = this.streamer();
      const params = await findParams(rec, await this.deps.store.original(rec.id), "more", this.deps.config, [...(have.original ? [have.original] : []), ...have.products]);
      ({ products: added, searches } = await findMoreProducts(params, have, streamer, { signal, images: this.deps.images }));
      this.deps.log(`[troonooz] ${rec.id} found ${added.length} more similar products in ${sec(Date.now() - started)} (${searches.length} searches)`);
    }
    return this.deps.store.update(rec.id, (r) => {
      if (!r.products) return;
      // Lists found before batches have no count: all of them are shown.
      r.products.shown = shownOf(r.products);
      const list = r.products.products;
      const add = added.filter((p) => !list.some((q) => sameProduct(p, q))).slice(0, Math.max(0, FIND_LIMITS.maxProducts - list.length));
      list.push(...add);
      r.products.searches = [...r.products.searches, ...searches];
      if (!add.length) r.products.exhausted = true;
    });
  }

  private async morePosts(rec: AnalysisRecord, have: TrendingFinds, signal?: AbortSignal): Promise<AnalysisRecord | null> {
    const started = Date.now();
    let added: TrendingPost[];
    let searches: string[] = [];
    if (this.deps.config.demo || rec.demo) {
      added = demoMoreTrending(rec, have);
    } else {
      const streamer = this.streamer();
      const params = await findParams(rec, await this.deps.store.original(rec.id), "more-trending", this.deps.config, have.posts);
      ({ posts: added, searches } = await findMoreTrending(params, have, streamer, signal));
      this.deps.log(`[troonooz] ${rec.id} found ${added.length} more trending posts in ${sec(Date.now() - started)} (${searches.length} searches)`);
    }
    return this.deps.store.update(rec.id, (r) => {
      if (!currentTrending(r.trending)) return;
      if (!r.trending) return;
      // Lists found before batches have no count: all of them are shown.
      r.trending.shown = shownOf(r.trending);
      const list = r.trending.posts;
      const add = added.filter((p) => !list.some((q) => samePost(p, q))).slice(0, Math.max(0, FIND_LIMITS.maxPosts - list.length));
      list.push(...add);
      r.trending.searches = [...r.trending.searches, ...searches];
      if (!add.length) r.trending.exhausted = true;
    });
  }

  private async look(rec: AnalysisRecord, kind: FindKind, signal?: AbortSignal): Promise<ProductFinds | TrendingFinds> {
    if (this.deps.config.demo || rec.demo) return kind === "products" ? demoProducts(rec) : demoTrending(rec);
    const streamer = this.streamer();
    const started = Date.now();
    const params = await findParams(rec, await this.deps.store.original(rec.id), kind, this.deps.config);
    const found = kind === "products" ? await findProducts(params, streamer, { signal, images: this.deps.images }) : await findTrending(params, streamer, signal);
    const count = "posts" in found ? `${found.posts.length} trending posts` : `${found.products.length} similar products${found.original ? " and the original" : ""}`;
    this.deps.log(`[troonooz] ${rec.id} found ${count} in ${sec(Date.now() - started)} (${found.searches.length} searches)`);
    return found;
  }

  private streamer(): Streamer {
    if (!this.deps.streamer) throw Object.assign(new Error("No Claude credentials are configured on the server. Set ANTHROPIC_API_KEY."), { code: "not_configured" });
    return this.deps.streamer;
  }

  /** Runs `work` once for `key` at a time; callers that arrive while it runs share its result. */
  private once(key: string, work: () => Promise<AnalysisRecord>): Promise<AnalysisRecord> {
    const running = this.running.get(key);
    if (running) return running;
    const p = work().finally(() => this.running.delete(key));
    this.running.set(key, p);
    return p;
  }
}
