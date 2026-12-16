import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import type { FocusArea, FinalReport, Report } from "../src/analysis/schema.js";
import { ftsQuery, KnowledgeBase } from "../src/knowledge/base.js";
import { imagePrint, textHash, type Fingerprint } from "../src/knowledge/fingerprint.js";
import { extractFindings, formatGroups } from "../src/knowledge/findings.js";
import { claimWords, formatKnownClaims, makesClaim, sameClaim } from "../src/knowledge/claims.js";
import type { StorySignature } from "../src/knowledge/triage.js";
import { DatabaseSync } from "node:sqlite";
import { ReportStore, type AnalysisRecord } from "../src/server/store.js";
import { postScreenshot } from "./helpers.js";

let dir: string;
let kb: KnowledgeBase;
let seq = 0;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "troonooz-kb-"));
  kb = new KnowledgeBase(dir);
});
afterEach(async () => {
  kb.close();
  await rm(dir, { recursive: true, force: true });
});

const HOUR = 3_600_000;
const T0 = new Date("2026-11-20T12:00:00Z");
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

function record(opts: {
  report?: Report;
  prints?: Fingerprint[];
  focus?: FocusArea[];
  web?: boolean;
  demo?: boolean;
  createdAt?: Date;
  disputed?: boolean;
  linkedTo?: string;
  signature?: StorySignature;
  mode?: "quick" | "thorough";
}): AnalysisRecord {
  const report = opts.report ?? SAMPLE_NEWS_REPORT;
  return {
    id: `report${String(++seq).padStart(4, "0")}`,
    created_at: (opts.createdAt ?? T0).toISOString(),
    completed_at: (opts.createdAt ?? T0).toISOString(),
    duration_ms: 1000,
    demo: opts.demo ?? false,
    model: "claude-opus-5-5",
    input: {
      source: "web",
      focus: opts.focus ?? [],
      web_research: opts.web ?? true,
      mode: opts.mode,
      text_excerpt: "",
      urls: [],
      page: null,
      thumbnails: [],
      notes: [],
      fingerprints: opts.prints ?? [],
      story_signature: opts.signature ?? null,
    },
    signals: [],
    domains: [],
    report: { ...report, sources: report.sources.map((s) => ({ ...s, seen: true })) } as FinalReport,
    research: { queries: [], fetched: [], urlsSeen: 0, unseenCitedUrls: [] },
    usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, web_search_requests: 0, web_fetch_requests: 0 },
    turns: 1,
    zooms: 0,
    disputed: opts.disputed ? { at: T0.toISOString(), note: "" } : null,
    linked_to: opts.linkedTo ?? null,
  };
}

const url = (u: string): Fingerprint => ({ ref: "link1", kind: "url", value: u });
const text = (t: string): Fingerprint => ({ ref: "text", kind: "text", value: textHash(t)! });
const req = (over: Partial<Parameters<KnowledgeBase["findMatch"]>[1]> = {}) => ({ focus: [] as FocusArea[], webResearch: true, demo: false, now: at(1), ...over });
const LONG = "This miracle fruit reverses diabetes overnight according to doctors everywhere";

describe("instant matches", () => {
  it("matches the same link and rejects a different one", async () => {
    const rec = record({ prints: [url("example.org/story")] });
    kb.indexReport(rec);
    expect(await kb.findMatch([url("example.org/story")], req())).toMatchObject({ id: rec.id, matchedOn: ["url"] });
    expect(await kb.findMatch([url("example.org/other")], req())).toBeNull();
  });

  it("matches a re-shared screenshot but not a different post in the same layout", async () => {
    const post = await postScreenshot("SHARK on I-95 right now!! Stay inside!! This is crazy everyone share");
    const rec = record({ prints: [(await imagePrint("img1", post))!] });
    kb.indexReport(rec);
    const reshared = (await imagePrint("img1", await sharp(post).resize(828).jpeg({ quality: 70 }).toBuffer()))!;
    const other = (await imagePrint("img1", await postScreenshot("Gas prices will drop to one dollar next week says governor")))!;
    expect((await kb.findMatch([reshared], req()))?.id).toBe(rec.id);
    expect(await kb.findMatch([other], req())).toBeNull();
  });

  it("requires every submitted item to match, but accepts an earlier check that covered more", async () => {
    const rec = record({ prints: [url("example.org/story"), text(LONG)] });
    kb.indexReport(rec);
    expect((await kb.findMatch([url("example.org/story")], req()))?.id).toBe(rec.id);
    expect(await kb.findMatch([url("example.org/story"), text(`${LONG} and more`)], req())).toBeNull();
  });

  it("expires news quickly and sellers slowly", async () => {
    const news = record({ prints: [url("news.example/a")] });
    const vendor = record({ report: SAMPLE_VENDOR_REPORT, prints: [url("shop.example/deal")] });
    kb.indexReport(news);
    kb.indexReport(vendor);
    expect(await kb.findMatch([url("news.example/a")], req({ now: at(23) }))).not.toBeNull();
    expect(await kb.findMatch([url("news.example/a")], req({ now: at(25) }))).toBeNull();
    expect(await kb.findMatch([url("shop.example/deal")], req({ now: at(24 * 10) }))).not.toBeNull();
    expect(await kb.findMatch([url("shop.example/deal")], req({ now: at(24 * 15) }))).toBeNull();
  });

  it("only reuses checks that were at least as thorough and covered the requested focus", async () => {
    kb.indexReport(record({ prints: [url("a.example/x")], web: false }));
    expect(await kb.findMatch([url("a.example/x")], req())).toBeNull();
    expect(await kb.findMatch([url("a.example/x")], req({ webResearch: false }))).not.toBeNull();

    kb.indexReport(record({ prints: [url("b.example/x")], focus: ["vendor"] }));
    expect(await kb.findMatch([url("b.example/x")], req())).toBeNull();
    expect(await kb.findMatch([url("b.example/x")], req({ focus: ["vendor"] }))).not.toBeNull();
    expect(await kb.findMatch([url("b.example/x")], req({ focus: ["news"] }))).toBeNull();

    kb.indexReport(record({ prints: [url("c.example/x")] }));
    expect(await kb.findMatch([url("c.example/x")], req({ focus: ["news", "media"] }))).not.toBeNull();
  });

  it("never lets a quick check stand in for a thorough one", async () => {
    kb.indexReport(record({ prints: [url("q.example/x")], mode: "quick" }));
    expect(await kb.findMatch([url("q.example/x")], req())).toBeNull();
    expect(await kb.findMatch([url("q.example/x")], req({ mode: "quick" }))).not.toBeNull();
    kb.indexReport(record({ prints: [url("t.example/x")] })); // older reports have no mode: thorough
    expect(await kb.findMatch([url("t.example/x")], req({ mode: "quick" }))).not.toBeNull();
  });

  it("never reuses disputed or demo reports, and prefers the newest match", async () => {
    const old = record({ prints: [url("d.example/x")], createdAt: at(-2) });
    const newer = record({ prints: [url("d.example/x")], createdAt: at(-1) });
    kb.indexReport(old);
    kb.indexReport(newer);
    expect((await kb.findMatch([url("d.example/x")], req()))?.id).toBe(newer.id);
    kb.dispute(newer.id, "wrong");
    expect((await kb.findMatch([url("d.example/x")], req()))?.id).toBe(old.id);

    kb.indexReport(record({ prints: [url("e.example/x")], demo: true }));
    expect(await kb.findMatch([url("e.example/x")], req())).toBeNull();
    expect(await kb.findMatch([url("e.example/x")], req({ demo: true }))).not.toBeNull();
  });
});

describe("entity findings", () => {
  it("extracts claims, accounts, sellers, and media without storing who submitted", async () => {
    const news = extractFindings(record({ prints: [{ ref: "img1", kind: "image", value: "ab".repeat(32) }] }));
    expect(news.map((f) => f.kind).sort()).toEqual(["claim", "media", "source"]);
    expect(news.find((f) => f.kind === "media")!.key).toBe("ab".repeat(32));
    const vendor = extractFindings(record({ report: SAMPLE_VENDOR_REPORT }));
    expect(vendor.find((f) => f.kind === "vendor")!.key).toBe("luxebags-outlet.example");
    const message = extractFindings(record({ report: { ...SAMPLE_NEWS_REPORT, content: { ...SAMPLE_NEWS_REPORT.content, type: "message" } } }));
    expect(message.some((f) => f.kind === "source")).toBe(false);
  });

  it("finds earlier findings by keywords and domain, with agreement counts", () => {
    kb.indexReport(record({ createdAt: at(-48) }));
    kb.indexReport(record({ createdAt: at(-1), disputed: true }));
    kb.indexReport(record({ report: SAMPLE_VENDOR_REPORT }));

    const claims = kb.search("shark flooded highway", "claim", { demo: false });
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ kind: "claim", count: 2, verdicts: { contradicted: 2 }, disputed: true });
    const text = formatGroups(claims, at(0));
    expect(text).toContain("CLAIM:");
    expect(text).toContain("Seen in 2 checks");
    expect(text).toContain("flagged");

    expect(kb.search("luxebags-outlet.example", "any", { demo: false })[0]).toMatchObject({ kind: "vendor", verdict: "likely_scam" });
    expect(kb.search("Storm Watch Daily", "source", { demo: false })[0]?.kind).toBe("source");
    expect(kb.search("shark", "any", { demo: true })).toEqual([]);
  });

  it("survives hostile or empty search input", () => {
    kb.indexReport(record({}));
    expect(ftsQuery('"); DROP TABLE findings; --')).toBe('"drop" OR "table" OR "findings"');
    expect(() => kb.search('"); DROP TABLE findings; -- NEAR(', "any", { demo: false })).not.toThrow();
    expect(kb.search("  !!! ", "any", { demo: false })).toEqual([]);
  });

  it("surfaces related findings for the same content or seller domain", async () => {
    const rec = record({ prints: [url("news.example/a")] });
    kb.indexReport(rec);
    kb.indexReport(record({ report: SAMPLE_VENDOR_REPORT }));
    const byContent = await kb.related([url("news.example/a")], [], { demo: false });
    expect(byContent.map((g) => g.kind).sort()).toEqual(["claim", "media", "source"]);
    const byDomain = await kb.related([], ["luxebags-outlet.example"], { demo: false });
    expect(byDomain).toHaveLength(1);
    expect(byDomain[0]!.kind).toBe("vendor");
  });

  it("removes a deleted report everywhere", async () => {
    const rec = record({ prints: [url("news.example/a")] });
    kb.indexReport(rec);
    kb.removeReport(rec.id);
    expect(await kb.findMatch([url("news.example/a")], req())).toBeNull();
    expect(kb.search("shark", "any", { demo: false })).toEqual([]);
  });
});

describe("maintenance", () => {
  it("caches successful domain lookups for a week", () => {
    kb.saveDomain({ domain: "shop.example", registered: "2026-11-01", ageDays: 19, registrar: "R", error: null }, at(0));
    expect(kb.cachedDomain("shop.example", at(24))?.ageDays).toBe(20);
    expect(kb.cachedDomain("shop.example", at(24 * 8))).toBeNull();
    kb.saveDomain({ domain: "bad.example", registered: null, ageDays: null, registrar: null, error: "HTTP 500" });
    expect(kb.cachedDomain("bad.example")).toBeNull();
  });

  it("rebuilds itself from the saved JSON reports", async () => {
    const store = new ReportStore(dir);
    await store.init();
    await store.save(record({ prints: [url("news.example/a")] }));
    await store.save(record({ report: SAMPLE_VENDOR_REPORT }));
    expect(await kb.syncFrom(store)).toBe(2);
    expect(await kb.syncFrom(store)).toBe(0);
    expect(kb.stats().reports).toBe(2);
  });
});

describe("stories", () => {
  const otherNews = (headline: string, claim: string): Report => ({
    ...SAMPLE_NEWS_REPORT,
    verdict: { ...SAMPLE_NEWS_REPORT.verdict, headline },
    content: { ...SAMPLE_NEWS_REPORT.content, author: "Other Page", description: headline },
    news: { ...SAMPLE_NEWS_REPORT.news!, claims: [{ ...SAMPLE_NEWS_REPORT.news!.claims[0]!, claim }] },
    media: null,
  });

  it("groups reports that share a seller website, and keeps unrelated ones apart", async () => {
    const a = record({ report: SAMPLE_VENDOR_REPORT, createdAt: at(-5) });
    const b = record({ report: { ...SAMPLE_VENDOR_REPORT, verdict: { ...SAMPLE_VENDOR_REPORT.verdict, headline: "Same scam store, new ad" } }, createdAt: at(-1) });
    const c = record({ report: otherNews("Moon landing photo is real", "The 1969 photos are genuine") });
    for (const r of [a, b, c]) {
      kb.indexReport(r);
      await kb.linkStory(r);
    }
    expect(kb.storyIdOf(a.id)).toBe(`st_${a.id}`);
    expect(kb.storyIdOf(b.id)).toBe(kb.storyIdOf(a.id));
    expect(kb.storyIdOf(c.id)).not.toBe(kb.storyIdOf(a.id));
    expect(kb.storyCount(false)).toBe(2);
    const story = kb.storyOf(b.id)!;
    expect(story.card).toMatchObject({ checks: 2, title: "Same scam store, new ad", latestReport: b.id });
    expect(story.members.map((m) => m.id)).toEqual([b.id, a.id]);
  });

  it("joins the story a report was explicitly linked to", async () => {
    const first = record({ prints: [url("x.example/1")], createdAt: at(-2) });
    const second = record({ report: otherNews("Shark photo again", "A shark swims in a flooded Miami street"), linkedTo: first.id });
    kb.indexReport(first);
    await kb.linkStory(first);
    kb.indexReport(second);
    await kb.linkStory(second);
    expect(kb.storyIdOf(second.id)).toBe(kb.storyIdOf(first.id));
  });

  it("finds stories from a description of new content, including triage signatures", async () => {
    const sig: StorySignature = { description: "Doctored photo of a great white shark beside cars", claims: [], entities: ["Hurricane Milo"], search_terms: "shark flood hurricane milo" };
    const r = record({ signature: sig });
    kb.indexReport(r);
    await kb.linkStory(r);
    const hits = kb.findStories("great white shark hurricane milo flood street", { demo: false, now: at(1) });
    expect(hits[0]).toMatchObject({ id: kb.storyIdOf(r.id), reusable: true, verdict: "untrustworthy" });
    expect(kb.findStories("tax refund text message", { demo: false })).toEqual([]);
    expect(kb.findStories("shark", { demo: true })).toEqual([]);
  });

  it("represents a story by its newest undisputed check, and drops reuse when that is disputed", async () => {
    const older = record({ prints: [url("y.example/1")], createdAt: at(-3) });
    const newer = record({ prints: [url("y.example/1")], createdAt: at(-1) });
    for (const r of [older, newer]) {
      kb.indexReport(r);
      await kb.linkStory(r);
    }
    const id = kb.storyIdOf(newer.id)!;
    expect(kb.storyCard(id, at(0))!.latestReport).toBe(newer.id);
    kb.dispute(newer.id, "");
    expect(kb.storyCard(id, at(0))).toMatchObject({ latestReport: older.id, reusable: true, disputed: false });
    kb.dispute(older.id, "");
    expect(kb.storyCard(id, at(0))).toMatchObject({ reusable: false, disputed: true });
  });

  it("shrinks and then removes a story as its reports are deleted", async () => {
    const a = record({ prints: [url("z.example/1")], createdAt: at(-2) });
    const b = record({ prints: [url("z.example/1")], createdAt: at(-1) });
    for (const r of [a, b]) {
      kb.indexReport(r);
      await kb.linkStory(r);
    }
    const id = kb.storyIdOf(a.id)!;
    kb.removeReport(b.id);
    expect(kb.storyCard(id)!.checks).toBe(1);
    kb.removeReport(a.id);
    expect(kb.storyCard(id)).toBeNull();
    expect(kb.storyCount(false)).toBe(0);
  });

  it("rebuilds an older database layout and regroups existing reports into stories", async () => {
    kb.close();
    const old = new DatabaseSync(join(dir, "knowledge.sqlite"));
    old.exec("DROP TABLE IF EXISTS reports; CREATE TABLE reports (id TEXT PRIMARY KEY, created_at TEXT); PRAGMA user_version = 1;");
    old.close();
    kb = new KnowledgeBase(dir);
    const store = new ReportStore(dir);
    await store.init();
    const a = record({ report: SAMPLE_VENDOR_REPORT, createdAt: at(-2) });
    const b = record({ report: SAMPLE_VENDOR_REPORT, createdAt: at(-1) });
    await store.save(b);
    await store.save(a);
    expect(await kb.syncFrom(store)).toBe(2);
    expect(kb.storyIdOf(a.id)).toBe(`st_${a.id}`);
    expect(kb.storyIdOf(b.id)).toBe(`st_${a.id}`);
    expect(kb.stats()).toMatchObject({ reports: 2, stories: 1 });
  });
});

describe("the claim database", () => {
  const news = (claims: Array<{ claim: string; rating: string; urls?: string[] }>, confidence = "high"): Report =>
    ({
      ...SAMPLE_NEWS_REPORT,
      verdict: { ...SAMPLE_NEWS_REPORT.verdict, confidence },
      news: {
        ...SAMPLE_NEWS_REPORT.news!,
        claims: claims.map((c) => ({ claim: c.claim, rating: c.rating, explanation: "What the evidence shows.", source_urls: c.urls ?? ["https://example.org/fact-check"] })),
      },
    }) as Report;
  const SHARK = "A shark was swimming on the flooded I-95 during this week's hurricane.";
  const known = (passages: string[], hours = 1) => kb.knownClaims(passages, { demo: false, now: at(hours) });

  it("tells the same claim in other words from a different one", () => {
    const same = (a: string, b: string) => sameClaim(claimWords(a), claimWords(b));
    expect(same(SHARK, "Shark swimming on flooded I-95 during the hurricane this week")).toBe(true);
    expect(same("Flood killed 5 people in Austin", "Flood killed 50 people in Austin")).toBe(false);
    expect(same("The shark photo is real", "The shark photo is not real")).toBe(false);
    expect(same(SHARK, "A shark was seen at a flooded Miami beach during the hurricane")).toBe(false);
    // A longer passage makes the claim when nearly all of it is there.
    const post = claimWords("SHARK swimming on the flooded I-95 right now during this week's hurricane!! Stay inside, everyone share");
    expect(makesClaim(post, claimWords(SHARK))).toBe(true);
    expect(makesClaim(claimWords("Gas prices will drop to one dollar next week says governor"), claimWords(SHARK))).toBe(false);
  });

  it("knows a claim a review settled, with its sources, and gives it to Claude", () => {
    const rec = record({ report: news([{ claim: SHARK, rating: "contradicted" }, { claim: "The storm made landfall in Georgia", rating: "unverifiable" }]) });
    kb.indexReport(rec);
    const [c, ...rest] = known(["Shark swimming on flooded I-95 during the hurricane this week", "Something else entirely about tax policy"]);
    expect(rest).toHaveLength(0);
    expect(c).toMatchObject({ text: SHARK, stance: "false", confirmed: true, checks: 1, sources: ["https://example.org/fact-check"], reportIds: [rec.id] });
    const text = formatKnownClaims([c!], at(1));
    expect(text).toContain(`CONFIRMED FALSE: "${SHARK}"`);
    expect(text).toContain("https://example.org/fact-check");
    // A claim nobody could settle is kept, but never confirmed.
    expect(known(["The storm made landfall in Georgia"])[0]).toMatchObject({ confirmed: false, stance: null });
    expect(kb.knownClaims(["The storm made landfall in Georgia"], { demo: false, now: at(1), confirmedOnly: true })).toEqual([]);
    expect(kb.stats()).toMatchObject({ claims: 2, settled_claims: 1 });
    kb.removeReport(rec.id);
    expect(known([SHARK])).toEqual([]);
  });

  it("confirms nothing that is unsourced, from an unsure review, disputed, disagreed on, or old", () => {
    const one = (report: Report, opts: Parameters<typeof record>[0] = {}) => {
      const rec = record({ report, ...opts });
      kb.indexReport(rec);
      return rec;
    };
    one(news([{ claim: "Moon base opens to tourists in 2027", rating: "contradicted", urls: [] }], "medium"));
    expect(known(["Moon base opens to tourists in 2027"])[0]!.confirmed).toBe(false);
    one(news([{ claim: "Senator Vale resigned on Tuesday", rating: "supported" }], "low"));
    expect(known(["Senator Vale resigned on Tuesday"])[0]!.confirmed).toBe(false);
    one(news([{ claim: "Free concert in Central Park Friday", rating: "supported" }]), { disputed: true });
    expect(known(["Free concert in Central Park Friday"])[0]).toMatchObject({ confirmed: false, disputed: true });

    // Two reviews that disagree settle nothing; two that agree are relied on for longer.
    one(news([{ claim: "Acme recalled its Model 3 heaters", rating: "supported" }]));
    expect(known(["Acme recalled its Model 3 heaters"])[0]).toMatchObject({ confirmed: true, stance: "true" });
    one(news([{ claim: "Acme recalled its Model 3 heaters", rating: "contradicted" }]), { createdAt: at(2) });
    expect(known(["Acme recalled its Model 3 heaters"], 3)[0]).toMatchObject({ confirmed: false, stance: null, checks: 2 });

    one(news([{ claim: SHARK, rating: "contradicted" }]));
    expect(known([SHARK], 24 * 80)[0]!.confirmed).toBe(true);
    expect(known([SHARK], 24 * 100)[0]!.confirmed).toBe(false);
    one(news([{ claim: "Shark swimming on flooded I-95 during the hurricane this week", rating: "contradicted" }]), { createdAt: at(24) });
    expect(known([SHARK], 24 * 150)[0]).toMatchObject({ confirmed: true, checks: 2 });
  });

  it("lists and searches the database, and keeps demo claims apart", () => {
    kb.indexReport(record({ report: news([{ claim: SHARK, rating: "contradicted" }]) }));
    kb.indexReport(record({ report: news([{ claim: "Gas will cost one dollar next week", rating: "contradicted" }]), createdAt: at(5) }));
    kb.indexReport(record({ report: news([{ claim: "Demo claim about sharks", rating: "supported" }]), demo: true }));
    expect(kb.listClaims({ demo: false, now: at(6) }).map((c) => c.text)).toEqual(["Gas will cost one dollar next week", SHARK]);
    expect(kb.listClaims({ demo: false, q: "shark", now: at(6) }).map((c) => c.text)).toEqual([SHARK]);
    expect(kb.listClaims({ demo: false, allow: () => false })).toEqual([]);
  });

  it("knows a seller earlier reviews found untrustworthy by its website, unless a review ever found it reputable", () => {
    const vendor = SAMPLE_VENDOR_REPORT.vendor!;
    const site = vendor.website;
    kb.indexReport(record({ report: SAMPLE_VENDOR_REPORT }));
    const bad = kb.knownBadSellers([`https://www.${site.replace(/^https?:\/\//, "")}/sale`, "facebook.com"], { demo: false, now: at(1) });
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({ verdict: vendor.rating, name: vendor.name, checks: 1 });
    expect(kb.knownBadSellers([site], { demo: false, now: at(24 * 200) })).toEqual([]);
    kb.indexReport(record({ report: { ...SAMPLE_VENDOR_REPORT, vendor: { ...vendor, rating: "reputable", score: 90 } }, createdAt: at(-5) }));
    expect(kb.knownBadSellers([site], { demo: false, now: at(1) })).toEqual([]);
  });
});
