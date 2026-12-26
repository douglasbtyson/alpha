import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import {
  cleanProducts,
  cleanTrending,
  currentTrending,
  demoMoreTrending,
  demoProducts,
  demoTrending,
  findContext,
  findInstruction,
  findMoreProducts,
  findMoreTrending,
  findParams,
  findProducts,
  findTrending,
  FIND_LIMITS,
  PRODUCTS_TOOL,
  productView,
  shoppingSearch,
  shownOf,
  sourceKeys,
  TRENDING_TOOL,
  TRENDING_VERSION,
  trendingView,
  wantsMore,
  type FindRecord,
  type FoundProduct,
  type ProductFinds,
  type TrendingFinds,
  type TrendingPost,
} from "../src/analysis/finds.js";
import { imageFromHtml, noImages, pageImage, publicHttps, type FetchLike } from "../src/analysis/thumbs.js";
import type { Streamer } from "../src/analysis/analyzer.js";
import { UrlLedger } from "../src/analysis/grounding.js";
import { aiValues, priceStanding, worthOf } from "../src/analysis/value.js";
import { findKindOf } from "../src/server/finds.js";
import type { FinalReport } from "../src/analysis/schema.js";
import { message, testConfig } from "./helpers.js";

const grounded = (r: typeof SAMPLE_VENDOR_REPORT): FinalReport => ({ ...r, sources: r.sources.map((s) => ({ ...s, seen: true })) });
const VENDOR = grounded(SAMPLE_VENDOR_REPORT);
const NEWS = grounded(SAMPLE_NEWS_REPORT);

const record: FindRecord = {
  id: "abc",
  created_at: "2026-12-05T21:35:00Z",
  input: { text_excerpt: "Men's crew neck sweater, 70% off", urls: [], page: null },
  report: VENDOR,
};

const results = (...urls: string[]) => ({
  type: "web_search_tool_result",
  tool_use_id: "s1",
  content: urls.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "x", page_age: null })),
});

const ledgerOf = (...urls: string[]) => {
  const l = new UrlLedger();
  l.collect([results(...urls)] as never);
  return l;
};

const raw = (over: Record<string, unknown>) => ({
  name: "Thing",
  brand: "Brand",
  type: "sweater",
  price: "$30.00",
  price_value: 30,
  currency: "USD",
  url: "",
  rating: 4.5,
  reviews: 200,
  quality: 4,
  why: "Good wool, fair price",
  ...over,
});

describe("AI Value", () => {
  it("rates worth from quality and a star rating that counts for more with more reviews", () => {
    const none = { price_value: null, currency: null, rating: null, reviews: null, quality: null };
    expect(worthOf(none)).toBe(0.5);
    expect(worthOf({ ...none, quality: 5 })).toBe(1);
    expect(worthOf({ ...none, quality: 1 })).toBe(0);
    // A perfect rating from 3 reviews counts for less than 4.7 stars from 5,000.
    expect(worthOf({ ...none, rating: 5, reviews: 3 })).toBeLessThan(worthOf({ ...none, rating: 4.7, reviews: 5000 }));
  });

  it("rates price against the list's middle price: cheaper is better, unknown is neutral", () => {
    expect(priceStanding(null, 50)).toBe(0.5);
    expect(priceStanding(50, 50)).toBeCloseTo(0.5);
    expect(priceStanding(25, 50)).toBeGreaterThan(0.85);
    expect(priceStanding(100, 50)).toBeLessThan(0.15);
  });

  it("scores each product 1-10 against the rest of the list", () => {
    const p = (price: number | null, rating: number | null, reviews: number | null, quality: number | null) => ({ price_value: price, currency: price ? "USD" : null, rating, reviews, quality });
    const values = aiValues([p(40, 4.2, 300, 3), p(25, 4.6, 2000, 4), p(120, 3.1, 50, 2), p(null, null, null, null)]);
    expect(values).toHaveLength(4);
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
    }
    // Cheaper and better reviewed beats the original; dear and poorly reviewed scores lowest.
    expect(values[1]!).toBeGreaterThan(values[0]!);
    expect(values[2]!).toBeLessThan(values[0]!);
    expect(values[2]!).toBe(Math.min(...values));
    expect(aiValues([])).toEqual([]);
  });
});

describe("Similar Products and Trending Posts", () => {
  it("shows a finished review's products for something sold, trending posts otherwise, and neither with nothing to verify", () => {
    expect(findKindOf({ report: VENDOR })).toBe("products");
    expect(findKindOf({ report: NEWS })).toBe("trending");
    expect(findKindOf({ report: { ...NEWS, verdict: { ...NEWS.verdict, rating: "nothing_to_check" } } })).toBeNull();
  });

  it("tells Claude what was reviewed and what to find", () => {
    const text = findContext(record);
    expect(text).toContain("<review>");
    expect(text).toContain(SAMPLE_VENDOR_REPORT.verdict.headline);
    expect(findInstruction("products")).toMatch(/maker's own website/);
    expect(findInstruction("products")).toMatch(/never the same brand/);
    expect(findInstruction("trending")).toMatch(/3-5/);
    expect(findInstruction("trending")).toMatch(/every one about a different but similar story/);
    expect(findInstruction("trending")).toMatch(/None about this same story/);
    expect(findInstruction("trending")).not.toMatch(/exactly one about this same story/);
    const more = findInstruction("more", [{ name: "Acme Sweater", brand: "Acme" } as FoundProduct]);
    expect(more).toContain("Acme Sweater (Acme)");
    expect(more).toMatch(/5 more/);
    expect(findInstruction("products")).toMatch(/5 best similar products/);
    expect(findInstruction("products")).toMatch(/what kind of product it is/);
    const morePosts = findInstruction("more-trending", [{ title: "Shark photo is from 2011", source: "AP News", url: "https://apnews.com/a" } as TrendingPost]);
    expect(morePosts).toContain("AP News: Shark photo is from 2011 (https://apnews.com/a)");
    expect(morePosts).toMatch(/5 more pages and social posts/);
    expect(morePosts).toMatch(/different but similar story .*never this same story/);
  });

  it("asks the find model with a few searches and the list tool, Similar Products at a higher effort than Trending Posts", async () => {
    const config = testConfig({ findModel: "claude-haiku-5-5", findEffort: "low", productsEffort: "high" });
    const p = (await findParams(record, null, "products", config)) as unknown as { model: string; output_config: { effort: string }; tools: { name: string; max_uses?: number }[] };
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.output_config.effort).toBe("high");
    expect(p.tools.map((t) => t.name)).toEqual(["web_search", PRODUCTS_TOOL]);
    expect(p.tools[0]!.max_uses).toBe(FIND_LIMITS.searches.products);
    const more = (await findParams(record, null, "more", config)) as unknown as { output_config: { effort: string } };
    expect(more.output_config.effort).toBe("high");
    const t = (await findParams(record, null, "trending", config)) as unknown as { output_config: { effort: string }; tools: { name: string }[] };
    expect(t.output_config.effort).toBe("low");
    expect(t.tools[1]!.name).toBe(TRENDING_TOOL);
    const mt = (await findParams(record, null, "more-trending", config)) as unknown as { output_config: { effort: string }; tools: { name: string; max_uses?: number }[] };
    expect(mt.output_config.effort).toBe("low");
    expect(mt.tools.map((x) => x.name)).toEqual(["web_search", TRENDING_TOOL]);
    expect(mt.tools[0]!.max_uses).toBe(FIND_LIMITS.searches["more-trending"]);
  });

  it("keeps a product's page only when the searches surfaced it, else links a shopping search", () => {
    const ledger = ledgerOf("https://www.acme.com/sweater", "https://www.bestknit.com/crew");
    const { original, products } = cleanProducts(
      {
        original: raw({ name: "Acme Crew Sweater", brand: "Acme", url: "https://www.acme.com/sweater" }),
        similar: [
          raw({ name: "Bestknit Crew", brand: "Bestknit", url: "https://www.bestknit.com/crew" }),
          raw({ name: "Madeup Pullover", brand: "Madeup", url: "https://madeup.example/pullover" }),
          raw({ name: "Acme Other Sweater", brand: "ACME", url: "" }),
          raw({ name: "Bestknit Crew", brand: "Bestknit", url: "https://www.bestknit.com/crew" }),
          raw({ name: "", brand: "Nameless" }),
        ],
      },
      ledger,
    );
    expect(original).toMatchObject({ name: "Acme Crew Sweater", brand: "Acme", type: "sweater", link: "page", site: "acme.com", price_value: 30 });
    expect(products.map((p) => p.name)).toEqual(["Bestknit Crew", "Madeup Pullover"]);
    expect(products[0]).toMatchObject({ link: "page", url: "https://www.bestknit.com/crew" });
    expect(products[1]).toMatchObject({ link: "search", url: shoppingSearch("Madeup Pullover", "Madeup"), site: "google.com" });
  });

  it("skips brands already shown when finding more", () => {
    const shown = [{ name: "Bestknit Crew", brand: "Bestknit", url: "https://www.bestknit.com/crew", link: "page" } as FoundProduct];
    const { products } = cleanProducts({ original: null, similar: [raw({ name: "Bestknit Crew", brand: "Bestknit" }), raw({ name: "Woolly V-Neck", brand: "Woolly" })] }, ledgerOf(), shown, 5);
    expect(products.map((p) => p.name)).toEqual(["Woolly V-Neck"]);
  });

  it("keeps only trending posts the searches surfaced, without the word viral", () => {
    const posts = cleanTrending(
      {
        posts: [
          { title: "Shark photo goes viral again", source: "AP News", what: "Traces it to 2011", url: "https://apnews.com/a", kind: "news", posted: "2 days ago", engagement: "" },
          { title: "Made up", source: "Nowhere", what: "?", url: "https://nowhere.example/x", kind: "social", posted: "", engagement: "" },
          { title: "Thread", source: "r/weather on Reddit", what: "Locals post the real flood", url: "https://www.reddit.com/r/weather/1", kind: "forum", posted: "", engagement: "1,200 comments" },
        ],
      },
      ledgerOf("https://apnews.com/a", "https://www.reddit.com/r/weather/1"),
    );
    expect(posts.map((p) => p.url)).toEqual(["https://apnews.com/a", "https://www.reddit.com/r/weather/1"]);
    expect(posts[0]!.title).not.toMatch(/viral/i);
    expect(posts[1]).toMatchObject({ site: "reddit.com", posted: null, engagement: "1,200 comments" });
    expect(cleanTrending({ nope: true }, ledgerOf())).toEqual([]);
  });

  it("searches, then lists what it found (asking once more if Claude forgets the tool)", async () => {
    const calls: unknown[] = [];
    let turn = 0;
    const claude: Streamer = async (params) => {
      calls.push(params);
      turn++;
      if (turn === 1) return message([{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "crew sweater" } }, results("https://www.bestknit.com/crew")], "end_turn");
      return message(
        [{ type: "tool_use", id: "t1", name: PRODUCTS_TOOL, input: { original: null, similar: [raw({ name: "Bestknit Crew", brand: "Bestknit", url: "https://www.bestknit.com/crew" })] } }],
        "tool_use",
      );
    };
    const params = await findParams(record, null, "products", testConfig());
    const pictured = async (ps: FoundProduct[]) => ps.map((p) => ({ ...p, image: p.link === "page" ? `https://img.example.com/${p.brand}.jpg` : null }));
    const found = await findProducts(params, claude, { images: pictured });
    expect(calls).toHaveLength(2);
    expect(found.searches).toEqual(["crew sweater"]);
    expect(found.products[0]).toMatchObject({ name: "Bestknit Crew", link: "page", image: "https://img.example.com/Bestknit.jpg" });
    expect(found.shown).toBe(1);

    // The next five: only new brands.
    const more: Streamer = async () =>
      message([{ type: "tool_use", id: "t2", name: PRODUCTS_TOOL, input: { original: null, similar: [raw({ name: "Woolly V-Neck", brand: "Woolly" }), raw({ name: "Bestknit Crew", brand: "Bestknit" })] } }], "tool_use");
    const next = await findMoreProducts(await findParams(record, null, "more", testConfig(), found.products), found, more, { images: noImages });
    expect(next.products.map((p) => p.name)).toEqual(["Woolly V-Neck"]);
    expect(next.products[0]!.image).toBeNull();
  });

  it("finds trending posts", async () => {
    const claude: Streamer = async () =>
      message(
        [
          { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "shark highway" } },
          results("https://apnews.com/a"),
          { type: "tool_use", id: "t1", name: TRENDING_TOOL, input: { posts: [{ title: "Fact check", source: "AP News", what: "2011 photo", url: "https://apnews.com/a", kind: "news", posted: "", engagement: "" }] } },
        ],
        "tool_use",
      );
    const found = await findTrending(await findParams({ ...record, report: NEWS }, null, "trending", testConfig()), claude);
    expect(found.posts).toHaveLength(1);
    expect(found.posts[0]).toMatchObject({ source: "AP News", site: "apnews.com" });
    expect(found.shown).toBe(1);

    // Five more for Show More: only pages not found before.
    const more: Streamer = async () =>
      message(
        [
          { type: "server_tool_use", id: "s2", name: "web_search", input: { query: "shark highway reddit" } },
          results("https://apnews.com/a", "https://www.reddit.com/r/weather/1"),
          {
            type: "tool_use",
            id: "t2",
            name: TRENDING_TOOL,
            input: {
              posts: [
                { title: "Fact check again", source: "AP News", what: "Same page", url: "https://apnews.com/a", kind: "news", posted: "", engagement: "" },
                { title: "Locals post the real flood", source: "r/weather on Reddit", what: "Photos from the day", url: "https://www.reddit.com/r/weather/1", kind: "forum", posted: "Yesterday", engagement: "" },
              ],
            },
          },
        ],
        "tool_use",
      );
    const next = await findMoreTrending(await findParams({ ...record, report: NEWS }, null, "more-trending", testConfig(), found.posts), found, more);
    expect(next.posts.map((p) => p.url)).toEqual(["https://www.reddit.com/r/weather/1"]);
    expect(next.searches).toEqual(["shark highway reddit"]);
  });

  it("leaves out posts about this same story: every one is about a different but similar story", () => {
    const ledger = ledgerOf("https://a.com/1", "https://b.com/2", "https://c.com/3", "https://d.com/4");
    const post = (title: string, url: string, about?: string) => ({ title, about, source: `Outlet ${title}`, what: "", url, kind: "news", posted: "", engagement: "" });
    const first = cleanTrending(
      { posts: [post("Related one", "https://a.com/1", "related"), post("The story", "https://b.com/2", "same_story"), post("The story again", "https://c.com/3", "same_story"), post("Unmarked", "https://d.com/4")] },
      ledger,
    );
    expect(first.map((p) => [p.title, p.about])).toEqual([
      ["Related one", "related"],
      ["Unmarked", "related"],
    ]);
    const more = cleanTrending({ posts: [post("The story again", "https://c.com/3", "same_story"), post("Unmarked", "https://d.com/4")] }, ledger, [first[0]!], 5);
    expect(more.map((p) => p.title)).toEqual(["Unmarked"]);
  });

  it("keeps at most two posts from any one source, counting the ones already found", () => {
    const ledger = ledgerOf(
      "https://apnews.com/1",
      "https://apnews.com/2",
      "https://apnews.com/3",
      "https://x.com/AP/status/4",
      "https://x.com/NWS/status/5",
      "https://x.com/NWS/status/6",
      "https://x.com/NWS/status/7",
      "https://edition.cnn.com/8",
      "https://www.cnn.com/9",
      "https://cnn.com/10",
    );
    const post = (title: string, source: string, url: string) => ({ title, about: "related", source, what: "", url, kind: "news", posted: "", engagement: "" });
    const first = cleanTrending(
      {
        posts: [
          post("One", "AP News", "https://apnews.com/1"),
          post("Two", "Associated Press", "https://apnews.com/2"),
          post("Three", "AP News", "https://apnews.com/3"),
          post("Four", "@AP on X", "https://x.com/AP/status/4"),
          post("Five", "@NWS on X", "https://x.com/NWS/status/5"),
        ],
      },
      ledger,
    );
    // Same site counts as the same source; on X each account counts on its own.
    expect(first.map((p) => p.title)).toEqual(["One", "Two", "Four", "Five"]);
    const more = cleanTrending(
      {
        posts: [
          post("Six", "@NWS on X", "https://x.com/NWS/status/6"),
          post("Seven", "@NWS on X", "https://x.com/NWS/status/7"),
          post("Eight", "CNN", "https://edition.cnn.com/8"),
          post("Nine", "CNN Weather", "https://www.cnn.com/9"),
          post("Ten", "CNN", "https://cnn.com/10"),
        ],
      },
      ledger,
      first,
      5,
    );
    expect(more.map((p) => p.title)).toEqual(["Six", "Eight", "Nine"]);
    expect(sourceKeys({ source: "r/weather on Reddit", site: "reddit.com" })).toEqual(["name:r/weather"]);
    expect(sourceKeys({ source: "BBC News", site: "news.bbc.co.uk" })).toEqual(["name:bbcnews", "site:bbc.co.uk"]);
  });

  it("finds 3-5 at first, and looks again for lists found under older rules", () => {
    expect(findInstruction("trending")).toMatch(/at most 2 from any one source/i);
    expect(findInstruction("more-trending")).toMatch(/at most 2 from any one source/i);
    const ledger = ledgerOf(...Array.from({ length: 8 }, (_, i) => `https://site${i}.example/a`));
    const many = cleanTrending({ posts: Array.from({ length: 8 }, (_, i) => ({ title: `Post ${i}`, about: "related", source: `Outlet ${i}`, what: "", url: `https://site${i}.example/a`, kind: "news", posted: "", engagement: "" })) }, ledger);
    expect(many).toHaveLength(FIND_LIMITS.firstPosts);
    expect(FIND_LIMITS.firstPosts).toBe(5);
    const fresh = demoTrending(record);
    expect(fresh.version).toBe(TRENDING_VERSION);
    expect(currentTrending(fresh)).toBe(fresh);
    expect(currentTrending({ ...fresh, version: undefined })).toBeNull();
    // Lists that kept one post about the same story are looked up again too.
    expect(currentTrending({ ...fresh, version: 2 })).toBeNull();
    expect(currentTrending(null)).toBeNull();
  });

  it("skips posts already found, and stops at the limit it's given", () => {
    const ledger = ledgerOf("https://apnews.com/a", "https://apnews.com/b", "https://x.com/c");
    const have = [{ title: "Shark photo is from 2011", url: "https://apnews.com/a" } as TrendingPost];
    const post = (title: string, url: string) => ({ title, source: "AP News", what: "", url, kind: "news", posted: "", engagement: "" });
    const posts = cleanTrending(
      { posts: [post("Shark photo is from 2011!", "https://apnews.com/b"), post("Something new", "https://apnews.com/a"), post("New one", "https://x.com/c"), post("Another", "https://apnews.com/b")] },
      ledger,
      have,
      1,
    );
    expect(posts.map((p) => p.url)).toEqual(["https://x.com/c"]);
  });

  it("sends the trending posts shown so far, and whether Show More can add more", () => {
    const first = demoTrending(record);
    expect(first.posts.map((p) => p.about)).toEqual(["related", "related", "related", "related"]);
    expect(trendingView(first)).toMatchObject({ shown: 4, ready: 0, more: true });
    expect(wantsMore(first)).toBe(true);
    const ahead: TrendingFinds = { ...first, posts: [...first.posts, ...demoMoreTrending(record, first)] };
    expect(ahead.posts).toHaveLength(4 + FIND_LIMITS.batch);
    expect(new Set(ahead.posts.map((p) => p.url)).size).toBe(ahead.posts.length);
    expect(trendingView(ahead)).toMatchObject({ shown: 4, ready: 5, more: true });
    expect(trendingView(ahead).posts).toHaveLength(4);
    expect(wantsMore(ahead)).toBe(false);
    expect(trendingView({ ...ahead, shown: 9, exhausted: true }).more).toBe(false);
    // Lists found before Show More show everything found.
    expect(shownOf({ ...ahead, shown: undefined })).toBe(9);
  });

  it("sends the products shown so far, each with its AI Value, and whether Show More can add more", () => {
    const first = demoProducts(record);
    expect(first.products).toHaveLength(FIND_LIMITS.batch);
    expect(first.products[0]!.type).toBeTruthy();
    const view = productView(first);
    expect(view.original?.ai_value).toBeGreaterThanOrEqual(1);
    expect(view.products).toHaveLength(5);
    for (const p of view.products) expect(p.ai_value).toBeGreaterThanOrEqual(1);
    expect(view).toMatchObject({ shown: 5, ready: 0, more: true });
    expect(wantsMore(first)).toBe(true);

    // Five more found ahead: still five shown, five waiting, and no need to look again.
    const ahead: ProductFinds = { ...first, products: [...first.products, ...demoProducts(record).products.map((p, i) => ({ ...p, name: `${p.name} ${i}` }))] };
    expect(productView(ahead)).toMatchObject({ shown: 5, ready: 5, more: true });
    expect(productView(ahead).products).toHaveLength(5);
    expect(wantsMore(ahead)).toBe(false);
    // Nothing more turned up: Show More still shows the ones waiting, then stops.
    expect(productView({ ...ahead, exhausted: true }).more).toBe(true);
    expect(productView({ ...ahead, shown: 10, exhausted: true }).more).toBe(false);
    // Lists found before batches show everything found.
    expect(shownOf({ ...ahead, shown: undefined })).toBe(10);
  });
});

describe("product pictures", () => {
  it("reads the preview picture a page names for itself", () => {
    const base = "https://www.acme.com/p/sweater";
    expect(imageFromHtml('<head><meta property="og:image" content="https://cdn.acme.com/s.jpg?w=600&amp;h=600"></head>', base)).toBe("https://cdn.acme.com/s.jpg?w=600&h=600");
    // As WordPress writes it.
    expect(imageFromHtml('<meta property="og:image" content="https://i0.wp.com/acme.com/s.jpg?fit=1200%2C800&#038;ssl=1&#x26;v=2" />', base)).toBe("https://i0.wp.com/acme.com/s.jpg?fit=1200%2C800&ssl=1&v=2");
    expect(imageFromHtml("<meta content='/img/s.png' name='twitter:image'>", base)).toBe("https://www.acme.com/img/s.png");
    expect(imageFromHtml('<meta property="og:image" content="http://cdn.acme.com/s.jpg">', base)).toBe("https://cdn.acme.com/s.jpg");
    expect(imageFromHtml('<script type="application/ld+json">{"@type":"Product","image":["https:\/\/cdn.acme.com\/ld.jpg"]}</script>', base)).toBe("https://cdn.acme.com/ld.jpg");
    expect(imageFromHtml('<link rel="image_src" href="https://cdn.acme.com/l.jpg">', base)).toBe("https://cdn.acme.com/l.jpg");
    expect(imageFromHtml('<meta property="og:image" content="data:image/png;base64,AAAA">', base)).toBeNull();
    expect(imageFromHtml("<title>No picture</title>", base)).toBeNull();
  });

  it("only reads public https pages", () => {
    expect(publicHttps("https://www.acme.com/a")?.hostname).toBe("www.acme.com");
    for (const bad of ["http://acme.com/a", "https://localhost/a", "https://192.168.1.10/a", "https://[::1]/a", "https://router.lan/", "https://nas.local/", "https://pc.tail1234.ts.net/", "https://user:pw@acme.com/", "nope"]) {
      expect(publicHttps(bad)).toBeNull();
    }
  });

  it("follows redirects by hand, checking each, and gives up on anything that isn't a page", async () => {
    const seen: string[] = [];
    const fake: FetchLike = async (url) => {
      const u = String(url);
      seen.push(u);
      if (u === "https://acme.com/p") return new Response(null, { status: 301, headers: { location: "https://www.acme.com/p" } });
      if (u === "https://www.acme.com/p") return new Response('<html><head><meta property="og:image" content="/s.jpg"></head><body>…', { headers: { "content-type": "text/html; charset=utf-8" } });
      if (u === "https://evil.example.com/p") return new Response(null, { status: 302, headers: { location: "http://192.168.1.1/admin" } });
      return new Response("{}", { headers: { "content-type": "application/json" } });
    };
    expect(await pageImage("https://acme.com/p", { fetch: fake })).toBe("https://www.acme.com/s.jpg");
    expect(await pageImage("https://evil.example.com/p", { fetch: fake })).toBeNull();
    expect(seen).not.toContain("http://192.168.1.1/admin");
    expect(await pageImage("https://api.example.com/x", { fetch: fake })).toBeNull();
    expect(await pageImage("https://www.acme.com/slow", { fetch: () => new Promise(() => {}), timeoutMs: 20 })).toBeNull();
  });
});
