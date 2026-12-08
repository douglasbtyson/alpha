import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import {
  cleanProducts,
  cleanTrending,
  demoProducts,
  findContext,
  findInstruction,
  findMoreProducts,
  findParams,
  findProducts,
  findTrending,
  FIND_LIMITS,
  PRODUCTS_TOOL,
  shoppingSearch,
  TRENDING_TOOL,
  withValues,
  type FindRecord,
  type FoundProduct,
} from "../src/analysis/finds.js";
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
  it("shows a finished scoop's products for something sold, trending posts otherwise, and neither with nothing to verify", () => {
    expect(findKindOf({ report: VENDOR })).toBe("products");
    expect(findKindOf({ report: NEWS })).toBe("trending");
    expect(findKindOf({ report: { ...NEWS, verdict: { ...NEWS.verdict, rating: "nothing_to_check" } } })).toBeNull();
  });

  it("tells Claude what was scooped and what to find", () => {
    const text = findContext(record);
    expect(text).toContain("<scoop>");
    expect(text).toContain(SAMPLE_VENDOR_REPORT.verdict.headline);
    expect(findInstruction("products")).toMatch(/maker's own website/);
    expect(findInstruction("products")).toMatch(/never the same brand/);
    expect(findInstruction("trending")).toMatch(/3-6/);
    const more = findInstruction("more", [{ name: "Acme Sweater", brand: "Acme" } as FoundProduct]);
    expect(more).toContain("Acme Sweater (Acme)");
    expect(more).toMatch(/5 more/);
  });

  it("asks the find model at its effort, with a few searches and the list tool", async () => {
    const config = testConfig({ findModel: "claude-haiku-5-5", findEffort: "low" });
    const p = (await findParams(record, null, "products", config)) as unknown as { model: string; output_config: { effort: string }; tools: { name: string; max_uses?: number }[] };
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.output_config.effort).toBe("low");
    expect(p.tools.map((t) => t.name)).toEqual(["web_search", PRODUCTS_TOOL]);
    expect(p.tools[0]!.max_uses).toBe(FIND_LIMITS.searches.products);
    const t = (await findParams(record, null, "trending", config)) as unknown as { tools: { name: string }[] };
    expect(t.tools[1]!.name).toBe(TRENDING_TOOL);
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
    expect(original).toMatchObject({ name: "Acme Crew Sweater", link: "page", site: "acme.com", price_value: 30 });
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
    const found = await findProducts(params, claude);
    expect(calls).toHaveLength(2);
    expect(found.searches).toEqual(["crew sweater"]);
    expect(found.products[0]).toMatchObject({ name: "Bestknit Crew", link: "page" });

    // Show More adds to the list.
    const more: Streamer = async () =>
      message([{ type: "tool_use", id: "t2", name: PRODUCTS_TOOL, input: { original: null, similar: [raw({ name: "Woolly V-Neck", brand: "Woolly" }), raw({ name: "Bestknit Crew", brand: "Bestknit" })] } }], "tool_use");
    const all = await findMoreProducts(await findParams(record, null, "more", testConfig(), found.products), found, more);
    expect(all.products.map((p) => p.name)).toEqual(["Bestknit Crew", "Woolly V-Neck"]);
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
  });

  it("adds each product's AI Value to the list it sends", () => {
    const finds = withValues(demoProducts(record));
    expect(finds.original?.ai_value).toBeGreaterThanOrEqual(1);
    expect(finds.products).toHaveLength(FIND_LIMITS.firstProducts);
    for (const p of finds.products) expect(p.ai_value).toBeGreaterThanOrEqual(1);
    expect(withValues(demoProducts(record, 1)).products).toHaveLength(FIND_LIMITS.firstProducts + FIND_LIMITS.moreProducts);
  });
});
