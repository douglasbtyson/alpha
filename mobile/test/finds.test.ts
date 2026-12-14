import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import {
  findKindOf,
  forgetFinds,
  loadFinds,
  loadMore,
  loadMorePosts,
  moreState,
  prefetchFinds,
  productLabel,
  productRows,
  refreshPosts,
  remembered,
  rowTag,
  trendingItems,
  valueText,
  MAX_POSTS,
  MAX_PRODUCTS,
} from "../src/lib/finds";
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
  original: product({ name: "Acme Crew Sweater", brand: "Acme", type: "crew sweater", url: "https://www.acme.com/sweater", site: "acme.com", ai_value: 5 }),
  products: [
    product({ name: "Bestknit Crew", brand: "Bestknit", type: "crew neck sweater", image: "https://cdn.bestknit.com/crew.jpg", url: "https://www.bestknit.com/crew", site: "bestknit.com", ai_value: 8 }),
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
    moreTrending: async () => {
      calls.push("more-trending");
      return answers["more-trending"];
    },
  } as unknown as Client;
}

beforeEach(forgetFinds);

describe("Similar Products", () => {
  it("lists the reviewed product first, then similar ones, as Brand: type with pictures, prices, links, and the best value marked", () => {
    const rows = productRows(finds);
    expect(rows.map((r) => [r.label, r.scooped, r.price, r.value, r.best])).toEqual([
      ["Acme: crew sweater", true, "$30.00", 5, false],
      ["Bestknit: crew neck sweater", false, "$30.00", 8, true],
      // A list found before types shows the full name.
      ["Woolly V-Neck", false, "–", 3, false],
    ]);
    expect(rows[0]!.name).toBe("Acme Crew Sweater");
    expect(rows[0]!.link).toEqual({ name: "acme", url: "https://www.acme.com/sweater" });
    // A product whose page didn't turn up links to a shopping search for it.
    expect(rows[2]!.link).toEqual({ name: "shopping search", url: finds.products[1]!.url });
    expect(rows.map((r) => [r.image, r.initial])).toEqual([
      [null, "A"],
      ["https://cdn.bestknit.com/crew.jpg", "B"],
      [null, "W"],
    ]);
    expect(rows.map(rowTag)).toEqual(["Reviewed · acme.com", "Best value", ""]);
    expect(rowTag({ scooped: true, where: "", best: true })).toBe("Reviewed · Best value");
    expect(productLabel({ name: "Thing", brand: "", type: "jacket" })).toBe("Thing");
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
    expect(moreState(finds, true, null)).toEqual({ label: "Finding more…", enabled: false });
    expect(moreState(finds, false, 0).enabled).toBe(false);
    expect(moreState({ ...finds, more: false }, false, null)).toEqual({ label: "No more found", enabled: false });
    expect(moreState({ ...finds, products: Array.from({ length: MAX_PRODUCTS }, () => product({})) }, false, null).label).toBe("No more found");
  });
});

describe("Trending Posts", () => {
  it("lists each post as its headline and who posted it, then when it was posted, what it adds, and how widely it's shared", () => {
    const items = trendingItems(trending);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ source: "AP News", title: "Shark photo is from 2011", posted: "2 days ago", engagement: "12K shares", link: { name: "apnews" } });
    expect(items[0]!.sub).toBe("2 days ago · Traces the photo · 12K shares");
    expect(items[1]!.sub).toBe("Locals post the real flood");
    // No period before the " · " that follows it.
    expect(trendingItems({ ...trending, posts: [{ ...trending.posts[0]!, what: "Traces the photo." }] })[0]!.sub).toBe("2 days ago · Traces the photo · 12K shares");
  });

  it("names who posted it once: not again at the start or end of its headline, and its site when Claude gave none", () => {
    const post = trending.posts[0]!;
    const items = trendingItems({
      ...trending,
      posts: [
        { ...post, title: "AP News: Shark photo is from 2011" },
        { ...post, source: "", title: "Photo: the real flood" },
        { ...post, source: "AP News:", title: "Report: it's from 2011" },
        { ...post, title: "Shark photo is a fake - AP News" },
        { ...post, title: "Sharks and storms — a history | AP News" },
        { ...post, title: "Fact check - not a shark" },
      ],
    });
    expect(items.map((t) => [t.source, t.title])).toEqual([
      ["AP News", "Shark photo is from 2011"],
      ["apnews", "Photo: the real flood"],
      ["AP News", "Report: it's from 2011"],
      ["AP News", "Shark photo is a fake"],
      ["AP News", "Sharks and storms — a history"],
      ["AP News", "Fact check - not a shark"],
    ]);
  });

  it("has Show More add the next five, then stop when there are no more", async () => {
    expect(moreState(trending, false, null)).toEqual({ label: "Show More", enabled: true });
    expect(moreState({ ...trending, more: false }, false, null).label).toBe("No more found");
    expect(moreState({ ...trending, posts: Array.from({ length: MAX_POSTS }, () => trending.posts[0]!) }, false, null).enabled).toBe(false);
    const calls: string[] = [];
    const longer = { ...trending, posts: [...trending.posts, { ...trending.posts[0]!, url: "https://apnews.com/b" }] };
    const client = fakeClient({ "trending:tap": { status: "done", trending }, "more-trending": { status: "done", trending: longer } }, calls);
    expect((await loadMorePosts(client, "abc"))!.posts).toHaveLength(4);
    expect(remembered("abc", "trending")!.posts).toHaveLength(4);
    // Opening Trending Posts asks the server again (so it finds the next five ahead), but a shorter list doesn't replace a longer one.
    expect(await refreshPosts(client, "abc")).toBeNull();
    expect(remembered("abc", "trending")!.posts).toHaveLength(4);
    expect(calls).toEqual(["more-trending", "trending:tap"]);
    forgetFinds();
    expect((await refreshPosts(client, "abc"))!.posts).toHaveLength(3);
  });
});

describe("finding them", () => {
  it("shows products for something sold, trending posts otherwise, and neither with nothing to verify", () => {
    expect(findKindOf(record(SAMPLE_VENDOR_REPORT))).toBe("products");
    expect(findKindOf(record(SAMPLE_NEWS_REPORT))).toBe("trending");
    expect(findKindOf(record({ ...SAMPLE_NEWS_REPORT, verdict: { ...SAMPLE_NEWS_REPORT.verdict, rating: "nothing_to_check" } }))).toBeNull();
  });

  it("starts the look-up when a finished review is opened, unless it's already found", async () => {
    const calls: string[] = [];
    prefetchFinds(fakeClient({ "trending:view": { status: "done", trending } }, calls), record(SAMPLE_NEWS_REPORT));
    expect(calls).toEqual(["trending:view"]);
    await new Promise((r) => setTimeout(r, 0));
    expect(remembered("abc", "trending")).toEqual(trending);
    // Trending Posts found already: nothing to ask.
    const again: string[] = [];
    prefetchFinds(fakeClient({}, again), record(SAMPLE_NEWS_REPORT, { trending }));
    expect(again).toEqual([]);
    // Similar Products found already are kept, and asked for anyway, so the next five are found ahead.
    forgetFinds();
    const ahead: string[] = [];
    prefetchFinds(fakeClient({}, ahead), record(SAMPLE_VENDOR_REPORT, { products: finds }));
    expect(ahead).toEqual(["products:view"]);
    expect(remembered("abc", "products")).toEqual(finds);
  });

  it("loads them in the background while they're being found, so they show at once when tapped", async () => {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const calls: string[] = [];
    const client = fakeClient({ "trending:view": { status: "finding" }, "trending:preload": { status: "done", trending } }, calls);
    prefetchFinds(client, record(SAMPLE_NEWS_REPORT));
    // Opened again while it loads: asked for once.
    prefetchFinds(client, record(SAMPLE_NEWS_REPORT));
    await tick();
    await tick();
    expect(calls).toEqual(["trending:view", "trending:preload"]);
    expect(remembered("abc", "trending")).toEqual(trending);
    // With finding early off, the server waits for the tap: nothing is loaded ahead.
    forgetFinds();
    const off: string[] = [];
    prefetchFinds(fakeClient({ "products:view": { status: "waiting" } }, off), record(SAMPLE_VENDOR_REPORT));
    await tick();
    await tick();
    expect(off).toEqual(["products:view"]);
    expect(remembered("abc", "products")).toBeNull();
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
