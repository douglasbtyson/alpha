import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import { applyGrounding, canonicalUrl, UrlLedger } from "../src/analysis/grounding.js";

type Block = Anthropic.Beta.BetaContentBlock;

describe("canonicalUrl", () => {
  it("ignores scheme, www, trailing slash, fragments and tracking params", () => {
    expect(canonicalUrl("https://www.Example.org/a/b/?utm_source=x&id=3#top")).toBe("example.org/a/b?id=3");
    expect(canonicalUrl("http://example.org/a/b?id=3")).toBe("example.org/a/b?id=3");
    expect(canonicalUrl("not a url")).toBeNull();
  });
});

describe("UrlLedger", () => {
  it("collects URLs from search results, fetches, citations, and tool stdout but not the model's own tool input", () => {
    const ledger = new UrlLedger();
    ledger.collect([
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "shark highway" } },
      {
        type: "web_search_tool_result",
        tool_use_id: "s1",
        content: [{ type: "web_search_result", url: "https://a.example/one", title: "One", encrypted_content: "zzz", page_age: null }],
      },
      { type: "server_tool_use", id: "s2", name: "web_fetch", input: { url: "https://b.example/page" } },
      {
        type: "web_fetch_tool_result",
        tool_use_id: "s2",
        content: { type: "web_fetch_result", url: "https://b.example/page", retrieved_at: null, content: { type: "document" } },
      },
      {
        type: "bash_code_execution_tool_result",
        tool_use_id: "s3",
        content: { type: "bash_code_execution_result", stdout: "see https://c.example/x and more", stderr: "", return_code: 0 },
      },
      {
        type: "text",
        text: "per the source",
        citations: [{ type: "web_search_result_location", url: "https://d.example/cited", title: "D", cited_text: "", encrypted_index: "" }],
      },
      { type: "tool_use", id: "t1", name: "submit_report", input: { sources: [{ url: "https://invented.example/fake" }] } },
    ] as unknown as Block[]);
    expect(ledger.queries).toEqual(["shark highway"]);
    expect(ledger.fetched).toEqual(["https://b.example/page"]);
    for (const u of ["https://a.example/one", "https://b.example/page", "https://c.example/x", "https://d.example/cited"]) {
      expect(ledger.has(u), u).toBe(true);
    }
    expect(ledger.has("https://invented.example/fake")).toBe(false);
    expect(ledger.has("https://a.example/one?utm_campaign=z")).toBe(true);
  });

  it("flags cited sources that never appeared in research", () => {
    const ledger = new UrlLedger();
    ledger.add(SAMPLE_NEWS_REPORT.sources[0]!.url);
    const { report, unseen } = applyGrounding(SAMPLE_NEWS_REPORT, ledger, ["https://user.example/submitted"]);
    expect(report.sources.map((s) => s.seen)).toEqual([true, false]);
    expect(unseen).toEqual([SAMPLE_NEWS_REPORT.sources[1]!.url]);
    expect(ledger.has("https://user.example/submitted")).toBe(true);
  });

  it("keeps a key issue's or the reviews' link only when the research surfaced it", () => {
    const ledger = new UrlLedger();
    ledger.add(SAMPLE_NEWS_REPORT.sources[0]!.url);
    const invented = "https://invented.example/review";
    const input = { ...SAMPLE_NEWS_REPORT, reviews: { ...SAMPLE_NEWS_REPORT.reviews, source_url: invented } };
    const { report, unseen } = applyGrounding(input, ledger, []);
    expect(report.key_issues.map((k) => k.source_url)).toEqual([SAMPLE_NEWS_REPORT.sources[0]!.url, "", ""]);
    expect(report.reviews.source_url).toBe("");
    expect(unseen).toEqual([SAMPLE_NEWS_REPORT.sources[1]!.url, invented]);
  });

  it("keeps a similar product's link when the research surfaced that page or another page on its site", () => {
    const ledger = new UrlLedger();
    ledger.add("https://www.apple.com/shop/buy-ipad/ipad");
    const input = {
      ...SAMPLE_VENDOR_REPORT,
      alternatives: [
        { name: "Apple Store", why: "Official seller", url: "https://apple.com" },
        { name: "Made-up Shop", why: "Cheaper", url: "https://made-up-shop.example/deal" },
        { name: "No link", why: "Well known", url: "" },
      ],
    };
    const { report, unseen } = applyGrounding(input, ledger, []);
    expect(report.alternatives.map((a) => a.url)).toEqual(["https://apple.com", "", ""]);
    expect(unseen).toContain("https://made-up-shop.example/deal");
  });

  it("keeps the product page when the research surfaced it or another page on its site", () => {
    const onSite = new UrlLedger();
    onSite.add("https://luxebags-outlet.example/about");
    expect(applyGrounding(SAMPLE_VENDOR_REPORT, onSite, []).report.product_page).toBe("https://luxebags-outlet.example/sale/designer-tote");
    const elsewhere = new UrlLedger();
    elsewhere.add("https://example.org/fake-online-stores");
    const { report, unseen } = applyGrounding(SAMPLE_VENDOR_REPORT, elsewhere, []);
    expect(report.product_page).toBe("");
    expect(unseen).toContain("https://luxebags-outlet.example/sale/designer-tote");
  });

  it("keeps a top source only when the research surfaced that page", () => {
    const ledger = new UrlLedger();
    ledger.add("https://example.org/storm-hoaxes");
    const { report } = applyGrounding(SAMPLE_NEWS_REPORT, ledger, []);
    expect(report.top_sources).toEqual(["https://example.org/storm-hoaxes"]);
    // Reports from before top sources have none.
    expect(applyGrounding({ ...SAMPLE_NEWS_REPORT, top_sources: undefined } as never, ledger, []).report.top_sources).toEqual([]);
  });

  it("keeps a similar post only when the research surfaced that very page", () => {
    const ledger = new UrlLedger();
    ledger.add("https://apnews.com/article/shark-photo-fake");
    const input = {
      ...SAMPLE_NEWS_REPORT,
      alternatives: [
        { name: "Shark photo is fake", why: "AP News: traces it to 2011", url: "https://www.apnews.com/article/shark-photo-fake?utm_source=x" },
        { name: "Made-up story", why: "AP News: invented", url: "https://apnews.com/article/never-written" },
        { name: "No link", why: "Somewhere", url: "" },
      ],
    };
    const { report, unseen } = applyGrounding(input, ledger, []);
    expect(report.alternatives.map((a) => a.name)).toEqual(["Shark photo is fake"]);
    expect(unseen).toContain("https://apnews.com/article/never-written");
  });
});
