/**
 * Runs the look-ups for a finished scoop's Similar Products and Trending Posts (see
 * analysis/finds.ts) and keeps what they found with the scoop, so each is found once. A look-up
 * already running is shared: when the app opens a scoop it starts one early (`start=view`), and a tap
 * on the child screen a moment later waits for that same one instead of starting another.
 */
import type { Config } from "../config.js";
import type { Streamer } from "../analysis/analyzer.js";
import {
  demoProducts,
  demoTrending,
  findMoreProducts,
  findParams,
  findProducts,
  findTrending,
  FIND_LIMITS,
  type FindKind,
  type ProductFinds,
  type TrendingFinds,
} from "../analysis/finds.js";
import { sellsSomething } from "../analysis/schema.js";
import type { AnalysisRecord, ReportStore } from "./store.js";

export interface FinderDeps {
  config: Config;
  store: ReportStore;
  streamer: Streamer | null;
  log: (message: string) => void;
}

/** Which one a finished scoop's second child screen shows; none for a scoop with nothing to verify. */
export function findKindOf(rec: Pick<AnalysisRecord, "report">): FindKind | null {
  if (rec.report.verdict.rating === "nothing_to_check") return null;
  return sellsSomething(rec.report) ? "products" : "trending";
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export class Finder {
  private running = new Map<string, Promise<AnalysisRecord>>();

  constructor(private deps: FinderDeps) {}

  /** Whether one is being found now. */
  isFinding(id: string, kind: FindKind | "more"): boolean {
    return this.running.has(`${id}:${kind}`);
  }

  /** What's been found already, if anything. */
  stored(rec: AnalysisRecord, kind: FindKind): ProductFinds | TrendingFinds | null {
    return (kind === "products" ? rec.products : rec.trending) ?? null;
  }

  /** Finds Similar Products or Trending Posts for a scoop (or returns them if found before), and keeps them. */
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

  /** Show More: 5 more similar products, after the ones found so far. */
  async more(rec: AnalysisRecord, signal?: AbortSignal): Promise<AnalysisRecord> {
    // The first list first (it may still be on its way).
    const withFirst = await this.find(rec, "products", signal);
    return this.once(`${rec.id}:more`, async () => {
      const fresh = (await this.deps.store.get(rec.id)) ?? withFirst;
      const have = fresh.products ?? withFirst.products!;
      if (have.products.length >= FIND_LIMITS.maxProducts) return fresh;
      const started = Date.now();
      let found: ProductFinds;
      if (this.deps.config.demo || fresh.demo) {
        found = this.demoMore(fresh, have);
      } else {
        const streamer = this.streamer();
        const params = await findParams(fresh, await this.deps.store.original(rec.id), "more", this.deps.config, [...(have.original ? [have.original] : []), ...have.products]);
        found = await findMoreProducts(params, have, streamer, signal);
        this.deps.log(`[troonooz] ${rec.id} Show More found ${found.products.length - have.products.length} more products in ${sec(Date.now() - started)}`);
      }
      const saved = await this.deps.store.update(rec.id, (r) => {
        r.products = found;
      });
      return saved ?? fresh;
    });
  }

  private demoMore(rec: AnalysisRecord, have: ProductFinds): ProductFinds {
    const rounds = Math.round((have.products.length - FIND_LIMITS.firstProducts) / FIND_LIMITS.moreProducts) + 1;
    const all = demoProducts(rec, rounds);
    return { ...have, products: [...have.products, ...all.products.slice(have.products.length)] };
  }

  private async look(rec: AnalysisRecord, kind: FindKind, signal?: AbortSignal): Promise<ProductFinds | TrendingFinds> {
    if (this.deps.config.demo || rec.demo) return kind === "products" ? demoProducts(rec) : demoTrending(rec);
    const streamer = this.streamer();
    const started = Date.now();
    const params = await findParams(rec, await this.deps.store.original(rec.id), kind, this.deps.config);
    const found = kind === "products" ? await findProducts(params, streamer, signal) : await findTrending(params, streamer, signal);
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
