import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import type { FinalReport, Report } from "../src/analysis/schema.js";
import { createApp } from "../src/server/app.js";
import { JobStore } from "../src/server/jobs.js";
import { pickRecent, pickSimilar, profileOf, RECENT, topicWords } from "../src/server/related.js";
import { ReportStore, type AnalysisRecord } from "../src/server/store.js";
import { testConfig } from "./helpers.js";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-04T12:00:00Z");
let seq = 0;

type Overrides = { content?: Partial<Report["content"]>; vendor?: Partial<NonNullable<Report["vendor"]>> | null; product?: Partial<NonNullable<Report["product"]>> | null; site?: string; headline?: string };

function record(base: Report, over: Overrides = {}, hoursAgo = 1, demo = false): AnalysisRecord {
  const report = {
    ...base,
    verdict: { ...base.verdict, headline: over.headline ?? base.verdict.headline },
    content: { ...base.content, ...over.content },
    vendor: over.vendor === null ? null : base.vendor || over.vendor ? ({ ...base.vendor, ...over.vendor } as Report["vendor"]) : null,
    product: over.product === null ? null : base.product || over.product ? ({ ...base.product, ...over.product } as Report["product"]) : null,
    site: { ...base.site, domain: over.site ?? base.site.domain },
    sources: base.sources.map((s) => ({ ...s, seen: true })),
  } as FinalReport;
  const at = new Date(NOW - hoursAgo * HOUR).toISOString();
  return {
    id: `audit${String(++seq).padStart(4, "0")}`,
    created_at: at,
    completed_at: at,
    duration_ms: 1000,
    demo,
    model: "test",
    input: { source: "shortcut", focus: [], web_research: true, text_excerpt: "", urls: [], page: null, thumbnails: [], notes: [] },
    signals: [],
    domains: [],
    report,
    research: { queries: [], fetched: [], urlsSeen: 0, unseenCitedUrls: [] },
    usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, web_search_requests: 0, web_fetch_requests: 0 },
    turns: 1,
    zooms: 0,
  };
}

const shark = (hoursAgo = 1) => record(SAMPLE_NEWS_REPORT, {}, hoursAgo);
const handbags = (over: Overrides = {}, hoursAgo = 1) => record(SAMPLE_VENDOR_REPORT, over, hoursAgo);

describe("topic words", () => {
  it("keeps the words that say what it's about", () => {
    expect(topicWords("Ad: 90%-off designer handbags from Luxe Bags Outlet")).toEqual(["designer", "handbag", "luxe", "bag", "outlet"]);
    expect(topicWords("SHARK on I-95 right now!! It's the shark's fin")).toEqual(["shark", "i-95", "fin"]);
    expect(topicWords("A sponsored Facebook post claims this")).toEqual([]);
  });
});

describe("Recent Audits", () => {
  const at = (h: number) => ({ id: `r${h}`, created_at: new Date(NOW - h * HOUR).toISOString() });

  it("shows up to 10 audits from the last 24 hours", () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 30].map(at);
    expect(pickRecent(list, NOW).map((r) => r.id)).toEqual(list.slice(0, RECENT.max).map((r) => r.id));
    const seven = [1, 2, 3, 4, 5, 6, 7, 30, 40].map(at);
    expect(pickRecent(seven, NOW)).toHaveLength(7);
  });

  it("goes further back when fewer than 5 ran in the last 24 hours", () => {
    const list = [1, 2, 30, 50, 70, 90, 100].map(at);
    expect(pickRecent(list, NOW).map((r) => r.id)).toEqual(["r1", "r2", "r30", "r50", "r70"]);
    expect(pickRecent([at(1), at(48)], NOW)).toHaveLength(2);
  });
});

describe("Similar Audits", () => {
  it("puts the same seller and website first, with what they share", () => {
    const target = profileOf(handbags());
    const sameSeller = profileOf(handbags({ headline: "Fake outlet store", content: { subject: "Ad: leather wallets 80% off" }, product: { name: "Leather wallets" } }));
    const otherShop = profileOf(handbags({ vendor: { name: "Sneaker Barn", website: "sneakerbarn.example" }, site: "sneakerbarn.example", content: { subject: "Ad: running sneakers", description: "An ad for running sneakers." }, product: { name: "Running sneakers" }, headline: "Established shoe store" }));
    const news = profileOf(shark());
    const out = pickSimilar(target, [target, sameSeller, otherShop, news]);
    expect(out[0]).toMatchObject({ id: sameSeller.id });
    expect(out[0]!.reasons[0]).toBe("Same seller: Luxe Bags Outlet");
    expect(out[0]!.reasons).toContain("Same website: luxebags-outlet.example");
    // Another ad for a product is still somewhat alike; the news post shares nothing.
    expect(out.map((m) => m.id)).toEqual([sameSeller.id, otherShop.id]);
    expect(out[1]!.reasons).toEqual(["Also an ad", "Also a product"]);
  });

  it("finds audits on the same topic, and ones the knowledge base ties to it", () => {
    const target = profileOf(shark());
    const again = profileOf(record(SAMPLE_NEWS_REPORT, { content: { subject: "Video: shark swimming on a flooded highway", type: "video", platform: "TikTok" }, headline: "Old hoax again" }));
    const tied = profileOf(handbags());
    const out = pickSimilar(target, [target, again, tied], { sameStory: [tied.id] });
    expect(out.map((m) => m.id)).toEqual([tied.id, again.id]);
    expect(out[0]!.reasons[0]).toBe("Same story");
    expect(out[1]!.reasons[0]).toMatch(/^Also about (shark|flooded|highway)/);
    expect(out[1]!.reasons).toContain("Also a news story");
  });

  it("never mixes sample audits with real ones, or lists the audit itself", () => {
    const target = profileOf(shark());
    const demo = profileOf(record(SAMPLE_NEWS_REPORT, {}, 1, true));
    expect(pickSimilar(target, [target, demo])).toEqual([]);
  });
});

describe("GET /api/reports/:id/related", () => {
  let dir: string;
  let jobs: JobStore;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "troonooz-related-"));
    jobs = new JobStore();
  });
  afterEach(async () => {
    jobs.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("lists the recent and similar audits for the app's umbrella trees", async () => {
    const store = new ReportStore(dir);
    await store.init();
    const now = Date.now();
    const recs = [handbags({}, 0.5), handbags({ content: { subject: "Ad: leather wallets 80% off" } }, 2), shark(3)];
    for (const r of recs) {
      r.created_at = new Date(now - (recs.indexOf(r) + 1) * HOUR).toISOString();
      await store.save(r);
    }
    const app = createApp({ config: testConfig({ dataDir: dir }), streamer: null, store, jobs, log: () => {} });
    const res = await request(app).get(`/api/reports/${recs[0]!.id}/related`).expect(200);
    expect(res.body.recent.map((r: { id: string }) => r.id)).toEqual(recs.map((r) => r.id));
    expect(res.body.recent[0]).toMatchObject({ subject: "Ad: 90%-off designer handbags", headline: recs[0]!.report.verdict.headline, rating: "untrustworthy", reasons: [] });
    expect(res.body.similar.map((r: { id: string }) => r.id)).toEqual([recs[1]!.id]);
    expect(res.body.similar[0].reasons[0]).toBe("Same seller: Luxe Bags Outlet");
    expect(res.body.recent_hours).toBe(24);
    expect(res.body.audit).toMatchObject({ id: recs[0]!.id, subject: "Ad: 90%-off designer handbags" });
    await request(app).get("/api/reports/nosuchaudit/related").expect(404);
  });
});
