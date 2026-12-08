import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import { findKindOf, forgetFinds, loadFinds, loadMore, moreState, prefetchFinds, productRows, remembered, scoopedWhere, trendingItems, valueText, MAX_PRODUCTS } from "../src/lib/finds";
import type { Client } from "../src/lib/api";
import type { AnalysisRecord, FoundProduct, ProductFinds, Report, TrendingFinds } from "../src/lib/types";

const product = (over: Partial<FoundProduct>): FoundProduct => ({
  name: "Thing",
  brand: "Brand",
  price: "$30.00",
  price_value: 30,
  currency: "USD",
  url: "https://www.brand.com/thing",
  site: "brand.com",
  link: "page",
  rating: 4.5,
  reviews: 200,
  quality: 4,
  why: "Good wool, fair price",
  ai_value: 6,
  ...over,
});

const finds: ProductFinds = {
  original: product({ name: "Acme Crew Sweater", brand: "Acme", url: "https://www.acme.com/sweater", site: "acme.com", ai_value: 5 }),
  products: [
    product({ name: "Bestknit Crew", brand: "Bestknit", url: "https://www.bestknit.com/crew", site: "bestknit.com", ai_value: 8 }),
    product({ name: "Woolly V-Neck", brand: "Woolly", url: "https://www.google.com/search?tbm=shop&q=Woolly", site: "google.com", link: "search", price: null, ai_value: 3 }),
  ],
  found_at: "2026-12-08T00:00:00Z",
};

const trending: TrendingFinds = {
  posts: [
    { title: "Shark photo is from 2011", source: "AP News", what: "Traces the photo", url: "https://apnews.com/a", site: "apnews.com", kind: "news", posted: "2 days ago", engagement: "12K shares" },
    { title: "Thread", source: "r/weather on Reddit", what: "Locals post the real flood", url: "https://www.reddit.com/r/weather/1", site: "reddit.com", kind: "forum", posted: null, engagement: null },
    { title: "No link", source: "Nowhere", what: "?", url: "", site: "", kind: "other", posted: null, engagement: null },
  ],
  found_at: "2026-12-08T00:00:00Z",
};

const record = (report: unknown, extra: Partial<AnalysisRecord> = {}): AnalysisRecord =>
  ({ id: "abc", created_at: "2026-12-08T00:00:00Z", duration_ms: 1, demo: false, model: "m", input: { source: "app", thumbnails: [] }, report: report as Report, ...extra }) as AnalysisRecord;

function fakeClient(answers: Record<string, unknown>, calls: string[] = []): Client {
  return {
    finds: async (id: string, kind: string, start: string) => {
      calls.push(`${kind}:${start}`);
      return answers[`${kind}:${start}`] ?? { status: "finding" };
    },
    moreProducts: async () => {
      calls.push("more");
      return answers.more;
    },
  } as unknown as Client;
}

beforeEach(forgetFinds);

describe("Similar Products", () => {
  it("lists the scooped product first, then similar ones, with prices, links, and the best value marked", () => {
    const rows = productRows(finds);
    expect(rows.map((r) => [r.name, r.scooped, r.price, r.value, r.best])).toEqual([
      ["Acme Crew Sweater", true, "$30.00", 5, false],
      ["Bestknit Crew", false, "$30.00", 8, true],
      ["Woolly V-Neck", false, "–", 3, false],
    ]);
    expect(rows[0]!.link).toEqual({ name: "acme", url: "https://www.acme.com/sweater" });
    // A product whose page didn't turn up links to a shopping search for it.
    expect(rows[2]!.link).toEqual({ name: "shopping search", url: finds.products[1]!.url });
    expect(scoopedWhere(finds)).toBe("On acme.com");
    expect(scoopedWhere({ ...finds, original: { ...finds.original!, link: "search" } })).toMatch(/didn't turn up/);
    expect(productRows(null)).toEqual([]);
    expect(valueText(7)).toBe("7/10");
    expect(valueText(null)).toBe("–");
  });

  it("doesn't mark a best value when they're all the same", () => {
    const same = { ...finds, original: null, products: [product({ ai_value: 5 }), product({ name: "Other", ai_value: 5 })] };
    expect(productRows(same).some((r) => r.best)).toBe(false);
  });

  it("says when Show More is finding more, or has no more to find", () => {
    expect(moreState(finds, false, null)).toEqual({ label: "Show More", enabled: true });
    expect(moreState(finds, true, null)).toEqual({ label: "Finding 5 more…", enabled: false });
    expect(moreState(finds, false, 0).enabled).toBe(false);
    expect(moreState({ ...finds, products: Array.from({ length: MAX_PRODUCTS }, () => product({})) }, false, null).label).toBe("No more found");
  });
});

describe("Trending Posts", () => {
  it("lists each post with its site, who posted it, and when and how widely it's shared", () => {
    const items = trendingItems(trending);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "Shark photo is from 2011", source: "AP News", meta: "2 days ago · 12K shares", link: { name: "apnews" } });
    expect(items[1]!.meta).toBe("");
  });
});

describe("finding them", () => {
  it("shows products for something sold, trending posts otherwise, and neither with nothing to verify", () => {
    expect(findKindOf(record(SAMPLE_VENDOR_REPORT))).toBe("products");
    expect(findKindOf(record(SAMPLE_NEWS_REPORT))).toBe("trending");
    expect(findKindOf(record({ ...SAMPLE_NEWS_REPORT, verdict: { ...SAMPLE_NEWS_REPORT.verdict, rating: "nothing_to_check" } }))).toBeNull();
  });

  it("starts the look-up when a finished scoop is opened, unless it's already found", async () => {
    const calls: string[] = [];
    prefetchFinds(fakeClient({ "trending:view": { status: "done", trending } }, calls), record(SAMPLE_NEWS_REPORT));
    expect(calls).toEqual(["trending:view"]);
    await new Promise((r) => setTimeout(r, 0));
    expect(remembered("abc", "trending")).toEqual(trending);
    // Found already: nothing to ask.
    forgetFinds();
    const again: string[] = [];
    prefetchFinds(fakeClient({}, again), record(SAMPLE_VENDOR_REPORT, { products: finds }));
    expect(again).toEqual([]);
    expect(remembered("abc", "products")).toEqual(finds);
  });

  it("waits for what's found when the screen opens, and keeps it; Show More replaces the list", async () => {
    const calls: string[] = [];
    const client = fakeClient({ "products:tap": { status: "done", products: finds }, more: { status: "done", products: { ...finds, products: [...finds.products, product({ name: "More" })] } } }, calls);
    expect(await loadFinds(client, "abc", "products")).toEqual(finds);
    expect(await loadFinds(client, "abc", "products")).toEqual(finds);
    expect(calls).toEqual(["products:tap"]);
    const more = await loadMore(client, "abc");
    expect(more!.products).toHaveLength(3);
    expect(remembered("abc", "products")!.products).toHaveLength(3);
  });
});
