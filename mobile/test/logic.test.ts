import { describe, expect, it } from "vitest";
// The server's own sample reports, so the app is tested against the real report shape.
import { SAMPLE_NEWS_REPORT, SAMPLE_NOTHING_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import { auditTime, rowTime, scoreText, scoreTone, shownScore, timeAgo } from "../src/lib/labels";
import { stepsFrom } from "../src/lib/progress";
import { incomingServer, normalizeServer, tokenKey } from "../src/lib/server";
import type { Colors } from "../src/lib/theme";
import { SWAY, swayAt } from "../src/lib/sway";
import { createSky, makeStars, SKY, scrollShift, skyShift } from "../src/lib/stars";
import { alternativesOf, branchColor, buildTree, draftBrief, keyIssues, questionsOf, reviewsOf, scoopKind, siteName, subjectOf, synopsisOf, topOf, verdictLine, withoutDevice } from "../src/lib/tree";
import { CHILDREN, RING, STEER, angleDiff, cardWidth, edgePoint, childShift, childSpots, elbowPath, frontSpin, pathPieces, pathUpTo, project, ringAngle, ringPoint, rotate, soften, stageLayout, steerFor } from "../src/lib/tree3d";
import type { JobEvent, Report } from "../src/lib/types";

const record = (report: unknown, extra: Record<string, unknown> = {}) => ({ id: "abc", report: report as Report, story: null, ...extra });

describe("server address", () => {
  it("cleans up what people type", () => {
    expect(normalizeServer("desktop-pk1.tail1.ts.net")).toBe("https://desktop-pk1.tail1.ts.net");
    expect(normalizeServer("  https://desktop-pk1.tail1.ts.net/#/phone ")).toBe("https://desktop-pk1.tail1.ts.net");
    expect(normalizeServer("192.168.1.20:8787")).toBe("http://192.168.1.20:8787");
    expect(normalizeServer("localhost:8787")).toBe("http://localhost:8787");
    expect(normalizeServer("my-pc:8787")).toBe("http://my-pc:8787");
    expect(normalizeServer("http://my-pc.local:8787/")).toBe("http://my-pc.local:8787");
  });

  it("rejects things that aren't web addresses", () => {
    for (const bad of ["", "   ", "javascript:alert(1)", "ftp://x.example", "https://user:pw@x.example", "https://"]) expect(normalizeServer(bad)).toBeNull();
  });

  it("keys tokens by server so one server's token never goes to another", () => {
    expect(tokenKey("https://a.ts.net")).toBe("token.a.ts.net");
    expect(tokenKey("http://192.168.1.2:8787")).toBe("token.192.168.1.2_8787");
    expect(tokenKey("https://a.ts.net")).not.toBe(tokenKey("https://b.ts.net"));
  });

  it("adopts a linked server when none is set, and asks before switching", () => {
    const link = encodeURIComponent("https://pc.tail1.ts.net");
    expect(incomingServer(decodeURIComponent(link), null)).toEqual({ action: "adopt", server: "https://pc.tail1.ts.net" });
    expect(incomingServer("https://pc.tail1.ts.net", "https://pc.tail1.ts.net").action).toBe("none");
    expect(incomingServer("https://evil.example", "https://pc.tail1.ts.net")).toEqual({ action: "confirm", server: "https://evil.example" });
    expect(incomingServer(undefined, "https://pc.tail1.ts.net").action).toBe("none");
    expect(incomingServer(["javascript:alert(1)"], null).action).toBe("none");
  });
});

/** A section of the full review, wherever it sits. */
const groupOf = (t: ReturnType<typeof buildTree>, id: string) => t.topics.flatMap((x) => x.groups ?? []).find((g) => g.id === id);

/** A report as it was before the briefing existed (no synopsis, key issues, or reviews). */
const older = (r: Report): Report => {
  const { synopsis: _s, key_issues: _k, reviews: _r, ...rest } = r;
  return rest;
};

describe("audit briefing", () => {
  for (const [name, report] of [
    ["news", SAMPLE_NEWS_REPORT],
    ["vendor", SAMPLE_VENDOR_REPORT],
    ["nothing to check", SAMPLE_NOTHING_REPORT],
  ] as const) {
    it(`builds a one-screen briefing for the ${name} sample, now and from before the briefing existed`, () => {
      for (const r of [report, older(report)]) {
        const { brief } = buildTree(record(r));
        expect(brief.headline).toBe(report.verdict.headline);
        expect(brief.synopsis.length).toBeGreaterThan(0);
        expect(brief.issues.length).toBeLessThanOrEqual(3);
        expect(new Set(brief.issues.map((k) => k.id)).size).toBe(brief.issues.length);
        expect(brief.bottomLine).toBe(report.summary);
      }
    });
  }

  it("leads with a synopsis, then the key issues with the sites that back them, what people say, and the bottom line", () => {
    const r = SAMPLE_NEWS_REPORT;
    const { brief } = buildTree(record(r));
    expect(brief.synopsis).toBe(r.synopsis);
    expect(brief.issuesTitle).toBe("Key issues");
    expect(brief.issues[0]).toEqual({
      id: "issue-0",
      label: "Photo origin",
      text: r.key_issues![0]!.text,
      tone: "bad",
      link: { name: "example", url: r.key_issues![0]!.source_url },
    });
    // No link when the report has none.
    expect(brief.issues[2]!.link).toBeUndefined();
    // Posts and stories: what fact-checkers and others say.
    expect(brief.reviews).toEqual({
      title: "What others say",
      from: "Fact-checkers",
      verdict: "Debunked",
      tone: "bad",
      text: r.reviews!.text,
      link: { name: "example", url: r.reviews!.source_url },
    });
    expect(brief.bottomLine).toBe(r.summary);
  });

  it("says Reviews for what customers say, with where from, the rating, and how many", () => {
    const reviews = { kind: "customer_reviews" as const, source: "Trustpilot", rating: "4.0/5", count: "~300", tone: "mixed" as const, text: "Designs praised; slow shipping.", source_url: "https://www.trustpilot.com/review/x" };
    const b = buildTree(record({ ...SAMPLE_VENDOR_REPORT, reviews })).brief.reviews!;
    expect(b).toMatchObject({ title: "Reviews", from: "Trustpilot 4.0/5 · ~300 reviews", verdict: "Mixed", tone: "caution", link: { name: "trustpilot" } });
    // A count that says what it counts is left as it is.
    expect(buildTree(record(SAMPLE_VENDOR_REPORT)).brief.reviews!.from).toBe("Consumer forums · 2 threads");
    // Nothing to report: no reviews at all.
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).brief.reviews).toBeNull();
  });

  it("builds the briefing for reports made before it existed from the rest of the report", () => {
    const news = buildTree(record(older(SAMPLE_NEWS_REPORT))).brief;
    expect(news.synopsis).toBe(SAMPLE_NEWS_REPORT.background.simple);
    // The worst red flags, worst first, each labeled by what it's about.
    expect(news.issues.map((k) => [k.label, k.tone])).toEqual([
      ["Image", "bad"],
      ["Claims", "warn"],
      ["", "caution"],
    ]);
    expect(news.issues[0]!.text).toBe(SAMPLE_NEWS_REPORT.red_flags[0]!.description);
    expect(news.reviews).toBeNull();
    // What independent sources said about the product (or else the seller).
    const vendor = buildTree(record(older(SAMPLE_VENDOR_REPORT))).brief;
    expect(vendor.reviews).toEqual({ title: "Reviews", from: "", verdict: "Poor", tone: "bad", text: SAMPLE_VENDOR_REPORT.product!.summary });
    expect(reviewsOf({ ...older(SAMPLE_VENDOR_REPORT), product: null })).toMatchObject({ verdict: "Likely scam", text: SAMPLE_VENDOR_REPORT.vendor!.reputation_summary });
    // No red flags: the green ones, as key findings.
    const nothing = buildTree(record(older(SAMPLE_NOTHING_REPORT))).brief;
    expect(nothing.issuesTitle).toBe("Key findings");
    expect(nothing.issues).toEqual([{ id: "issue-0", label: "", text: SAMPLE_NOTHING_REPORT.green_flags![0], tone: "good" }]);
    // No background either: what the material shows, without calling it a screenshot.
    expect(synopsisOf({ ...older(SAMPLE_NOTHING_REPORT), background: undefined })).toBe("Chat conversation.");
  });

  it("colors concerns by the verdict and calls reassuring findings key findings", () => {
    const issue = (signal: "concern" | "reassuring" | "neutral") => ({ label: "Source", text: "Something found", signal, source_url: "" });
    expect(keyIssues({ ...SAMPLE_NEWS_REPORT, key_issues: [issue("concern")] }, "bad")[0]!.tone).toBe("bad");
    expect(keyIssues({ ...SAMPLE_NEWS_REPORT, key_issues: [issue("concern")] }, "caution")[0]!.tone).toBe("caution");
    expect(keyIssues({ ...SAMPLE_NEWS_REPORT, key_issues: [issue("concern")] }, "good")[0]!.tone).toBe("caution");
    const fine = { ...SAMPLE_NEWS_REPORT, verdict: { ...SAMPLE_NEWS_REPORT.verdict, rating: "trustworthy" as const, trust_score: 92 }, key_issues: [issue("reassuring"), issue("neutral")] };
    const { brief } = buildTree(record(fine));
    expect(brief.issues.map((k) => k.tone)).toEqual(["good", "neutral"]);
    expect(brief.issuesTitle).toBe("Key findings");
  });

  it("shows at most three key issues, and links only to web pages", () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ label: `L${i}`, text: `Finding ${i}`, signal: "concern" as const, source_url: i === 0 ? "javascript:alert(1)" : "" }));
    const issues = keyIssues({ ...SAMPLE_NEWS_REPORT, key_issues: many }, "bad");
    expect(issues).toHaveLength(3);
    expect(issues[0]!.link).toBeUndefined();
  });

  it("gives the site behind each finding a short name", () => {
    expect(siteName("https://www.scamraven.com/check/soulisfree")).toBe("scamraven");
    expect(siteName("https://www.trustpilot.com/review/x")).toBe("trustpilot");
    expect(siteName("https://news.bbc.co.uk/story")).toBe("bbc");
    expect(siteName("https://en.wikipedia.org/wiki/X")).toBe("wikipedia");
    expect(siteName("https://localhost/x")).toBe("localhost");
  });

  it("shows the verdict in a few words under the title, next to the score", () => {
    const t = buildTree(record(SAMPLE_VENDOR_REPORT));
    expect(t.root.value).toBe("18"); // 12, shown weighted upward
    expect(verdictLine(t.root)).toBe("Likely scam store");
    expect(verdictLine(buildTree(record({ ...SAMPLE_NEWS_REPORT, verdict: { ...SAMPLE_NEWS_REPORT.verdict, tag: "True story • wrong date" } })).root)).toBe("True story • wrong date");
    // Older reports have no such words: their verdict, without how sure it is.
    expect(verdictLine(buildTree(record({ ...SAMPLE_VENDOR_REPORT, verdict: { ...SAMPLE_VENDOR_REPORT.verdict, tag: undefined } } as never)).root)).toBe("Untrustworthy");
    expect(verdictLine(buildTree(record(SAMPLE_NOTHING_REPORT)).root)).toBe("Nothing to verify");
  });
});

describe("child screens under a finished review", () => {
  it("hangs Ask AI and Similar Products under something sold or promoted", () => {
    const t = buildTree(record(SAMPLE_VENDOR_REPORT));
    expect(t.kids.map((k) => [k.id, k.title])).toEqual([
      ["ask", "Ask AI"],
      ["alternatives", "Similar Products"],
    ]);
    expect(t.alternatives!.kind).toBe("products");
    expect(t.alternatives!.items.map((a) => a.name)).toEqual(SAMPLE_VENDOR_REPORT.alternatives!.map((a) => a.name));
  });

  it("hangs Ask AI and Trending Posts under an article, post, or claim, each post with its site as a link", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    expect(t.kids.map((k) => k.title)).toEqual(["Ask AI", "Trending Posts"]);
    expect(t.alternatives!.kind).toBe("posts");
    expect(t.alternatives!.items[0]).toMatchObject({ name: SAMPLE_NEWS_REPORT.alternatives![0]!.name, link: { name: "example" } });
    // A feed of up to five, so the first screen fits on the phone.
    const many = { ...SAMPLE_NEWS_REPORT, alternatives: Array.from({ length: 8 }, (_, i) => ({ name: `Post ${i}`, why: "Outlet", url: `https://news${i}.example/a` })) };
    expect(alternativesOf(many as unknown as Report)!.items).toHaveLength(5);
    expect(alternativesOf({ ...SAMPLE_VENDOR_REPORT, alternatives: many.alternatives } as unknown as Report)!.items).toHaveLength(3);
  });

  it("colors My Scoops rows by kind: products, posts, or nothing to verify, also from older servers", () => {
    expect(scoopKind({ kind: "products", content_type: "social_post", rating: "mixed" })).toBe("products");
    expect(scoopKind({ content_type: "online_store", rating: "untrustworthy" })).toBe("products");
    expect(scoopKind({ content_type: "advertisement", rating: "mixed" })).toBe("products");
    expect(scoopKind({ content_type: "news_article", rating: "mostly_trustworthy" })).toBe("posts");
    expect(scoopKind({ content_type: "social_post", rating: "nothing_to_check" })).toBe("nothing");
  });

  it("says when there are none, and that older reviews don't list them", () => {
    const none = alternativesOf({ ...SAMPLE_VENDOR_REPORT, alternatives: [] } as unknown as Report)!;
    expect(none.items).toEqual([]);
    expect(none.empty).toMatch(/No trustworthy similar products/);
    const older = alternativesOf({ ...SAMPLE_NEWS_REPORT, alternatives: undefined } as unknown as Report)!;
    expect(older.title).toBe("Trending Posts");
    expect(older.empty).toMatch(/before December 2026/);
  });

  it("has no alternatives for something with nothing to verify, but still Ask AI (with no Refocus)", () => {
    const t = buildTree(record(SAMPLE_NOTHING_REPORT));
    expect(t.alternatives).toBeNull();
    expect(t.kids.map((k) => [k.id, k.title])).toEqual([["ask", "Ask AI"]]);
    expect(t.refocus).toBeNull();
  });

  it("offers Refocus on posts and products, with the report's other focuses", () => {
    expect(buildTree(record(SAMPLE_VENDOR_REPORT)).refocus).toEqual({ foci: SAMPLE_VENDOR_REPORT.other_foci });
    expect(buildTree(record(SAMPLE_NEWS_REPORT)).refocus).toEqual({ foci: SAMPLE_NEWS_REPORT.other_foci });
  });

  it("ends a post review's briefing with Top Sources: up to 3 that the research surfaced", () => {
    const top = buildTree(record(SAMPLE_NEWS_REPORT)).brief.top!;
    expect(top).toMatchObject({ kind: "sources", title: "Top Sources" });
    expect(top.items.map((x) => x.url)).toEqual(SAMPLE_NEWS_REPORT.top_sources);
    expect(top.items[0]).toMatchObject({ name: SAMPLE_NEWS_REPORT.sources[0]!.title, site: "example", why: "" });
    const source = (n: number, site = `site${n}.example`, seen = true) => ({ title: `Source ${n}`, url: `https://${site}/p${n}`, supports: "", seen });
    const sources = [source(1), source(2, "site1.example"), source(3, "site3.example", false), source(4), source(5), source(6)];
    // The report's own choice, in its order, without one the research never surfaced or one that isn't a source.
    const chosen = topOf({ ...SAMPLE_NEWS_REPORT, sources, top_sources: ["http://www.site5.example/p5/", "https://site3.example/p3", "https://nowhere.example/x", "https://site1.example/p1"] } as unknown as Report)!;
    expect(chosen.items.map((x) => x.name)).toEqual(["Source 5", "Source 1"]);
    // Reports from before top sources: their first sources, one from each site, 3 at most.
    const older = topOf({ ...SAMPLE_NEWS_REPORT, sources, top_sources: undefined } as unknown as Report)!;
    expect(older.items.map((x) => x.name)).toEqual(["Source 1", "Source 4", "Source 5"]);
    expect(topOf({ ...SAMPLE_NEWS_REPORT, top_sources: [] } as unknown as Report)).toBeNull();
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).brief.top).toBeUndefined();
  });

  it("ends a product review's briefing with Top Alternatives: up to 3 linked vendors", () => {
    const top = buildTree(record(SAMPLE_VENDOR_REPORT)).brief.top!;
    expect(top).toMatchObject({ kind: "vendors", title: "Top Alternatives" });
    // A vendor whose own page didn't come up in the research links to a web search for it.
    expect(top.items[0]).toMatchObject({ name: "The brand's own store", site: "web search", url: "https://www.google.com/search?q=The%20brand's%20own%20store" });
    const alt = (name: string, url = "") => ({ name, why: "Selling since 1966.", url });
    const many = topOf({ ...SAMPLE_VENDOR_REPORT, alternatives: [alt("Best Buy", "https://www.bestbuy.com/site/x"), alt("best buy"), alt("Apple Store", "https://apple.com"), alt("Target"), alt("Costco")] } as unknown as Report)!;
    expect(many.items.map((x) => [x.name, x.site, x.why])).toEqual([
      ["Best Buy", "bestbuy", "Selling since 1966"],
      ["Apple Store", "apple", "Selling since 1966"],
      ["Target", "web search", "Selling since 1966"],
    ]);
    expect(topOf({ ...SAMPLE_VENDOR_REPORT, alternatives: [] } as unknown as Report)).toBeNull();
  });

  it("links a product review to the product's page, with a warning below 86", () => {
    const scam = buildTree(record(SAMPLE_VENDOR_REPORT)).brief.product!;
    expect(scam).toMatchObject({ label: "Product page", host: "luxebags-outlet.example", link: { url: SAMPLE_VENDOR_REPORT.product_page } });
    expect(scam.warning).toBe("Scored 18: troonooz advises against buying here.");
    // No page found: the store's own site instead; and none for a social site.
    const store = buildTree(record({ ...SAMPLE_VENDOR_REPORT, product_page: "" })).brief.product!;
    expect(store).toMatchObject({ label: "Store website", link: { url: "https://luxebags-outlet.example" } });
    const social = { ...SAMPLE_VENDOR_REPORT, product_page: "", vendor: { ...SAMPLE_VENDOR_REPORT.vendor!, website: "www.facebook.com" }, site: { ...SAMPLE_VENDOR_REPORT.site, domain: "" } };
    expect(buildTree(record(social)).brief.product).toBeUndefined();
    // The warning by the score as shown: orange, yellow, then none from 86 (green).
    const at = (trust_score: number) => buildTree(record({ ...SAMPLE_VENDOR_REPORT, verdict: { ...SAMPLE_VENDOR_REPORT.verdict, rating: "mixed", trust_score } })).brief.product!.warning;
    expect(at(40)).toBe("Scored 60: be careful buying here.");
    expect(at(60)).toBe("Scored 80: check the details before you buy.");
    expect(at(70)).toBe("Scored 85: check the details before you buy.");
    expect(at(72)).toBe("");
    // Not for posts.
    expect(buildTree(record({ ...SAMPLE_NEWS_REPORT, product_page: "https://shop.example/x" })).brief.product).toBeUndefined();
  });

  it("offers three questions to ask: the report's own, topped up by kind for older reports", () => {
    expect(questionsOf(SAMPLE_VENDOR_REPORT as unknown as Report)).toEqual(SAMPLE_VENDOR_REPORT.questions);
    const olderNews = questionsOf({ ...SAMPLE_NEWS_REPORT, questions: undefined } as unknown as Report);
    expect(olderNews).toHaveLength(3);
    expect(olderNews[0]).toBe("Is this story true?");
    const one = questionsOf({ ...SAMPLE_VENDOR_REPORT, questions: ["Can I get a refund?"] } as unknown as Report);
    expect(one).toEqual(["Can I get a refund?", "Is this seller safe to buy from?", "What should I watch out for?"]);
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).questions).toHaveLength(3);
  });
});

describe("a running review's briefing", () => {
  const steps = [
    { id: "step-0", icon: "\u{1F50E}", text: "Searched: “shark highway”", now: false },
    { id: "step-1", icon: "✍", text: "Writing the report", now: true },
  ];

  it("shows only the steps before anything is written", () => {
    const b = draftBrief(null, steps, "neutral");
    expect(b).toMatchObject({ headline: "", synopsis: "", issues: [], reviews: null, bottomLine: "", sources: [], live: steps });
  });

  it("grows as the report is written: headline, synopsis, key issues (the last still being written), reviews, bottom line", () => {
    const b = draftBrief(
      {
        rating: "untrustworthy",
        trust_score: 12,
        confidence: "high",
        headline: "Copycat store selling fake bags",
        summary: "Don't buy",
        explanation: "",
        synopsis: "A three-week-old store",
        key_issues: [
          { label: "Domain", text: "Registered three weeks ago", signal: "concern", source_url: "https://www.scamraven.com/x" },
          { label: "Payment", text: "Bank transfer o", signal: "", source_url: "" },
        ],
        reviews: { kind: "customer_reviews", source: "Trustpilot", rating: "1.4/5", count: "~60", tone: "negative", text: "Buyers say nothing arrived", source_url: "" },
        settled: true,
      },
      steps,
      "bad",
    );
    expect(b.headline).toBe("Copycat store selling fake bags");
    expect(b.synopsis).toBe("A three-week-old store");
    expect(b.issues.map((k) => [k.label, k.tone, k.link?.name])).toEqual([
      ["Domain", "bad", "scamraven"],
      ["Payment", "neutral", undefined],
    ]);
    expect(b.reviews).toMatchObject({ title: "Reviews", from: "Trustpilot 1.4/5 · ~60 reviews", verdict: "Negative", tone: "bad" });
    expect(b.bottomLine).toBe("Don't buy");
    expect(b.live).toEqual(steps);
  });
});

describe("Full Review", () => {
  it("has three sections, in order: Insight, Authenticity, and Signals", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    expect(t.topics.map((x) => x.title)).toEqual(["Insight", "Authenticity", "Signals"]);
    expect(t.topics.map((x) => x.id)).toEqual(["insight", "authenticity", "signals"]);
    // Insight: the claims (and related reviews when there are some). The verdict is in the briefing.
    expect(t.topics[0]!.groups!.map((g) => g.id)).toEqual(["news"]);
    expect(t.topics[0]!.badge).toBe("1 claim");
    // Signals: red and green flags together.
    expect(t.topics[2]!.groups!.map((g) => g.id)).toEqual(["red", "green"].filter((id) => groupOf(t, id)));
    // Authenticity: what was checked for being genuine. The sources fold out under the briefing instead.
    const auth = t.topics[1]!.groups!.map((g) => g.id);
    expect(auth).not.toContain("sources");
    expect(auth).toContain("media");
    for (const topic of t.topics) expect(topic.icon.length).toBeGreaterThan(0);
    const ids = t.topics.flatMap((topic) => [topic.id, ...(topic.groups ?? []).flatMap((g) => [g.id, ...g.leaves.map((l) => l.id)])]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves Insight out when there are no claims or related audits", () => {
    expect(buildTree(record(SAMPLE_VENDOR_REPORT)).topics.map((x) => x.id)).toEqual(["authenticity", "signals"]);
  });

  it("puts the seller, the product, and the websites under Authenticity, with no scores of their own", () => {
    const rec = { ...record(SAMPLE_VENDOR_REPORT), domains: [{ domain: "luxebags-outlet.shop", registered: "2026-10-01", ageDays: 21, registrar: "Example Registrar", error: null }] };
    const t = buildTree(rec);
    const auth = t.topics.find((x) => x.id === "authenticity")!;
    expect(auth.groups!.map((g) => g.id)).toEqual(["seller", "product", "websites"]);
    expect(auth.badge).toBe("Seller · Product · Websites");
    expect(auth.tone).toBe("bad");
    expect(auth.summary).toBeUndefined();
    expect(groupOf(t, "seller")!.badge).toBe("Likely scam");
    expect(groupOf(t, "product")!.badge).toBe("Poor");
    // The main website's assessment comes first, then how old each other website is.
    const v = SAMPLE_VENDOR_REPORT;
    const sites = groupOf(t, "websites")!;
    expect(sites.badge).toBe("Little-known site");
    expect(sites.leaves[0]).toMatchObject({ title: v.site!.domain, badge: "Little-known site", tone: "bad", detail: v.site!.summary, url: `https://${v.site!.domain}` });
    expect(sites.leaves[1]).toMatchObject({ title: "luxebags-outlet.shop", badge: "21 days old", tone: "warn", url: "https://luxebags-outlet.shop" });
  });

  it("shows one score: the trust score, and no other number anywhere", () => {
    for (const report of [SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT]) {
      const t = buildTree(record(report));
      expect(t.root.value).toBe(String(shownScore(report.verdict.trust_score)));
      const shown = JSON.stringify({ topics: t.topics, brief: t.brief });
      expect(shown).not.toMatch(/\b(?:Vendor|Product|Site|Images|Authenticity|Article)\s+\d+\b/);
      expect(shown).not.toMatch(/ · \d+"/);
      expect(groupOf(t, "media")?.badge ?? "Manipulated").toBe("Manipulated");
    }
  });

  it("says whether the main website is well known, and folds in its age", () => {
    const known = { ...SAMPLE_VENDOR_REPORT, site: { domain: "www.Amazon.com", well_known: true, score: 92, summary: "A long-established store." } };
    const t = buildTree({ ...record(known), domains: [{ domain: "amazon.com", registered: "1994-11-01", ageDays: 11700, registrar: "MarkMonitor", error: null }] });
    const sites = groupOf(t, "websites")!;
    expect(sites.badge).toBe("Well-known site");
    expect(sites.leaves).toHaveLength(1);
    expect(sites.leaves[0]).toMatchObject({ title: "amazon.com", badge: "Well-known site", tone: "good" });
    expect(sites.leaves[0]!.detail).toContain("32 years old");
    // Older reports have no website assessment: only the ages.
    const old = buildTree({ ...record({ ...SAMPLE_VENDOR_REPORT, site: undefined }), domains: [{ domain: "a.example", registered: "2020-01-01", ageDays: 2000, registrar: null, error: null }] });
    expect(groupOf(old, "websites")!.badge).toBe("1 checked");
  });

  it("lists red flags most serious first, each by its short label, in full when tapped", () => {
    const red = groupOf(buildTree(record(SAMPLE_NEWS_REPORT)), "red")!;
    expect(red.leaves[0]).toMatchObject({ title: "Known composite photo", badge: "Critical", detail: SAMPLE_NEWS_REPORT.red_flags[0]!.description });
    const order = ["Critical", "High", "Medium", "Low"];
    const ranks = red.leaves.map((l) => order.indexOf(l.badge!));
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  it("keeps source links and lists the sources each claim cites", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    // The sources fold out under the briefing, each with its site's short name.
    expect(groupOf(t, "sources")).toBeUndefined();
    expect(t.brief.sources.map((l) => l.url)).toEqual(SAMPLE_NEWS_REPORT.sources.map((s) => s.url));
    expect(t.brief.sources[0]).toMatchObject({ site: "example", title: SAMPLE_NEWS_REPORT.sources[0]!.title, unseen: false });
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).brief.sources).toEqual([]);
    const claims = groupOf(t, "news")!;
    expect(claims.badge).toBe("False");
    const cited = SAMPLE_NEWS_REPORT.news!.claims.some((c) => c.source_urls.some((u) => SAMPLE_NEWS_REPORT.sources.some((s) => s.url === u)));
    expect(claims.leaves.some((l) => l.links?.length)).toBe(cited);
  });

  it("shows no number for nothing-to-check verdicts", () => {
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).root.value).toBe("–");
  });

  it("adds related audits of the same story to Insight, but not the audit itself", () => {
    const story = {
      id: "s1",
      title: "Shark on the highway",
      checks: 3,
      members: [
        { id: "abc", created_at: "2026-11-01T00:00:00Z", headline: "This one", rating: "untrustworthy", trust_score: 10 },
        { id: "def", created_at: "2026-11-02T00:00:00Z", headline: "Earlier audit", rating: "untrustworthy", trust_score: 12 },
      ],
    };
    const t = buildTree(record(SAMPLE_NEWS_REPORT, { story }));
    const related = t.topics[0]!.groups!.find((g) => g.id === "related")!;
    expect(related.leaves.map((l) => l.reportId)).toEqual(["def"]);
    expect(related.leaves[0]!.badge).toBe("Untrustworthy");
    expect(t.topics[0]!.badge).toBe("1 claim · 1 related");
  });

  it("gives information sections their own colors and judged ones their verdict color", () => {
    const c = { tone: { good: "G", ok: "O", caution: "C", warn: "W", bad: "B", neutral: "N" }, hue: { sky: "S", violet: "V" } } as unknown as Colors;
    expect(branchColor({ id: "sources", tone: "neutral" }, c)).toBe("S");
    expect(branchColor({ id: "websites", tone: "neutral" }, c)).toBe("S");
    expect(branchColor({ id: "related", tone: "neutral" }, c)).toBe("V");
    expect(branchColor({ id: "red", tone: "bad" }, c)).toBe("B");
    expect(branchColor({ id: "green", tone: "good" }, c)).toBe("G");
  });
});

describe("evidence tree: everything from the report", () => {
  it("leaves what's going on and what to do out", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    for (const id of ["story", "next", "verdict"]) expect(groupOf(t, id)).toBeUndefined();
  });

  it("puts what was audited at the top, without the verdict's words", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    expect(t.root.subject).toBe(SAMPLE_NEWS_REPORT.content.subject);
    expect(t.root.headline).toBe(SAMPLE_NEWS_REPORT.verdict.headline);
    expect(t.root.subject).not.toContain(t.root.verdict);
  });

  it("titles audits made before reports had a subject from what they show, without the site", () => {
    const content = { ...SAMPLE_NEWS_REPORT.content, subject: undefined };
    expect(subjectOf(content)).toBe("Flooded Multi-Lane Highway with a Shark Fin and Body Visible Beside…");
    expect(subjectOf({ ...content, description: "A screenshot of a chat conversation." })).toBe("Chat Conversation");
    expect(subjectOf({ ...content, description: "" })).toBe("Social media post");
    expect(subjectOf({ ...content, subject: "  Facebook post: shark on I-95 " })).toBe("Shark on I-95");
    expect(subjectOf({ ...content, subject: "Instagram ad for 90%-off designer handbags", type: "advertisement", platform: "Instagram" })).toBe("90%-Off Designer Handbags");
  });

  it("never says the material is an iPhone screenshot", () => {
    const content = { ...SAMPLE_NEWS_REPORT.content, subject: undefined };
    for (const [input, out, title] of [
      ["iPhone screenshot of an Instagram reel about tariffs", "Instagram reel about tariffs", "Tariffs"],
      ["An iPhone screenshot showing a TikTok video", "TikTok video", "Video"],
      ["iPhone screenshot: Facebook ad for cheap sneakers", "Facebook ad for cheap sneakers", "Cheap Sneakers"],
      ["Instagram post (iPhone screenshot)", "Instagram post", "Post"],
      ["Reddit thread, screenshot from an iPhone", "Reddit thread", "Thread"],
      ["Facebook ad for iPhone 17 cases", "Facebook ad for iPhone 17 cases", "iPhone 17 Cases"],
    ] as const) {
      expect(withoutDevice(input)).toBe(out);
      expect(subjectOf({ ...content, subject: input })).toBe(title);
    }
    expect(subjectOf({ ...content, description: "An iPhone screenshot of a news article about a storm." })).toBe("Storm");
    const t = buildTree(record({ ...SAMPLE_NEWS_REPORT, synopsis: "An iPhone screenshot of a post claiming a shark swam on I-95.", content: { ...SAMPLE_NEWS_REPORT.content, platform: "iPhone screenshot" } }));
    expect(t.brief.synopsis).toBe("Post claiming a shark swam on I-95.");
    expect(JSON.stringify(t)).not.toMatch(/iphone screenshot/i);
  });

  it("puts how sure and when at the top, and how it was reviewed, and any dispute, under the briefing", () => {
    const created = "2026-12-01T10:00:00Z";
    const rec = { ...record(SAMPLE_VENDOR_REPORT), created_at: created, duration_ms: 42_000, input: { source: "app", mode: "quick" as const, thumbnails: [] }, disputed: { at: "x", note: "" } };
    const now = Date.parse("2026-12-01T10:05:00Z");
    const t = buildTree(rec, now);
    expect(t.root.confidence).toBe("High confidence");
    expect(t.root.when).toBe(auditTime(created, now));
    expect(t.root.dateline).toBe(`High confidence · ${auditTime(created, now)}`);
    expect(t.root.why).toBe(SAMPLE_VENDOR_REPORT.verdict.score_reason ?? "");
    expect(t.root.disputed).toBe(true);
    expect(t.brief.note).toBe("Quick review · took 42s");
    // Nothing to verify: no confidence worth giving, just when.
    expect(buildTree({ ...record(SAMPLE_NOTHING_REPORT), created_at: created }, now).root.dateline).toBe(auditTime(created, now));
    expect(t.brief.warning).toMatch(/flagged/);
    // Nothing about what would raise the score, or what kind of thing it was and where.
    expect(JSON.stringify(t.brief)).not.toMatch(/would raise|on Instagram|Advertisement on/i);
  });

  it("keeps every finding to one line, two at most, and shows the rest when tapped", () => {
    for (const report of [SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT]) {
      const t = buildTree(record(report));
      for (const g of t.topics.flatMap((x) => x.groups ?? [])) {
        for (const l of g.leaves) {
          expect(l.title.length).toBeLessThanOrEqual(80);
          if (l.title.endsWith("…")) expect(l.detail.length).toBeGreaterThan(l.title.length);
        }
      }
    }
  });
});

describe("3D tree", () => {
  it("puts the review's two child screens side by side under it, a little in front", () => {
    const [left, right] = childSpots(393, 2);
    expect(left!.w).toBe(CHILDREN.maxW);
    expect(left!.x + right!.x).toBeCloseTo(393, 6);
    expect(right!.x - left!.x).toBeCloseTo(CHILDREN.maxW + CHILDREN.gap, 6);
    expect(left!.x - left!.w / 2).toBeGreaterThanOrEqual(CHILDREN.edge);
    // On a narrow phone they shrink to fit.
    const narrow = childSpots(320, 2);
    expect(narrow[0]!.x - narrow[0]!.w / 2).toBeCloseTo(CHILDREN.edge, 6);
    expect(childSpots(393, 0)).toEqual([]);
    // One alone sits in the middle.
    expect(childSpots(393, 1)[0]!.x).toBeCloseTo(393 / 2, 6);
    // Turned, they shift the same way a little, as things further in front do.
    expect(childShift(100, 196, 0)).toBe(100);
    expect(childShift(196, 196, 0.1)).toBeGreaterThan(196);
  });

  it("routes the pipes to the children like a family tree: straight down, across, and down, never at a slant", () => {
    const route = elbowPath({ x: 196, y: 100 }, { x: 100, y: 140 }, 120);
    expect(route).toEqual([
      { x: 196, y: 100 },
      { x: 196, y: 120 },
      { x: 100, y: 120 },
      { x: 100, y: 140 },
    ]);
    for (const p of pathPieces(route)) expect(p.a.x === p.b.x || p.a.y === p.b.y).toBe(true);
    // Lined up: one straight pipe down.
    expect(elbowPath({ x: 196, y: 100 }, { x: 196.2, y: 140 })).toEqual([
      { x: 196, y: 100 },
      { x: 196, y: 140 },
    ]);
    // The pipe across stays between the two ends.
    expect(elbowPath({ x: 0, y: 0 }, { x: 10, y: 10 }, 50)[1]).toEqual({ x: 0, y: 10 });
  });

  it("lights a pipe a share of the way along it, for the light that runs down it", () => {
    const route = elbowPath({ x: 0, y: 0 }, { x: 40, y: 40 }, 20);
    // 20 down, 40 across, 20 down: 80 in all.
    expect(pathPieces(route).map((p) => [p.from, p.to])).toEqual([
      [0, 0.25],
      [0.25, 0.75],
      [0.75, 1],
    ]);
    const half = pathUpTo(route, 0.5);
    expect(half.tip).toEqual({ x: 20, y: 20 });
    expect(half.pieces).toHaveLength(2);
    expect(half.pieces[1]).toMatchObject({ to: 0.5, b: { x: 20, y: 20 } });
    expect(pathUpTo(route, 1).tip).toEqual({ x: 40, y: 40 });
    expect(pathUpTo(route, 0).pieces).toEqual([]);
  });

  it("puts every branch at the same height and the same distance from the trunk", () => {
    const L = 150;
    const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ringPoint(ringAngle(i, 8), 120, L));
    for (const p of pts) {
      expect(p.y).toBe(L);
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(120, 6);
    }
  });

  it("starts nearest you, goes round, ends front right, and never hides a branch straight behind the trunk", () => {
    for (const n of [2, 3, 5, 8, 11]) {
      const first = ringPoint(ringAngle(0, n), 100, 0);
      const last = ringPoint(ringAngle(n - 1, n), 100, 0);
      // Front and center for an odd number of branches, front left for an even number.
      expect(first.x).toBeLessThanOrEqual(1e-9);
      expect(first.z).toBeGreaterThan(Math.max(...Array.from({ length: n }, (_, i) => ringPoint(ringAngle(i, n), 100, 0).z)) - 1e-9);
      expect(last.x).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) expect(Math.abs(angleDiff(ringAngle(i, n), Math.PI))).toBeGreaterThan(0.2);
    }
    expect(ringAngle(0, 1)).toBe(0);
  });

  it("fits the ring on the screen and keeps the back of it clear of the subject box", () => {
    for (const width of [320, 375, 390, 430]) {
      const box = 76;
      const g = stageLayout(width, box, 14, 30);
      const at = (a: number) => project(rotate(ringPoint(a, g.radius, g.trunk), 0, RING.pitch, g.trunk), g.view);
      const root = project(rotate({ x: 0, y: 0, z: 0 }, 0, RING.pitch, g.trunk), g.view);
      expect(root.y).toBeCloseTo(14 + box, 6);
      for (const [i, n] of [...Array.from({ length: 10 }, (_, k) => [k, 10]), ...Array.from({ length: 9 }, (_, k) => [k, 9])] as [number, number][]) {
        const p = at(ringAngle(i, n));
        const scale = Math.min(RING.maxScale, p.scale);
        // Every card is on screen...
        expect(p.x - (RING.cardW / 2) * scale).toBeGreaterThanOrEqual(-1);
        expect(p.x + (RING.cardW / 2) * scale).toBeLessThanOrEqual(width + 1);
        // ...below the subject box, and above the bottom of the stage.
        expect(p.y - (RING.cardH / 2) * scale).toBeGreaterThan(root.y + 4);
        expect(p.y + (RING.cardH / 2) * scale).toBeLessThan(g.height);
      }
    }
  });

  it("looks down on the ring: the front is lower and nearer than the back", () => {
    const g = stageLayout(390, 70, 14, 30);
    const front = project(rotate(ringPoint(0, g.radius, g.trunk), 0, RING.pitch, g.trunk), g.view);
    const back = project(rotate(ringPoint(Math.PI, g.radius, g.trunk), 0, RING.pitch, g.trunk), g.view);
    expect(front.y).toBeGreaterThan(back.y);
    expect(front.scale).toBeGreaterThan(back.scale);
    expect(front.depth).toBeGreaterThan(back.depth);
    expect(front.x).toBeCloseTo(195, 6);
  });

  it("turns the ring as one to bring an opened branch to the front and center", () => {
    for (const n of [1, 2, 3, 6, 9]) {
      for (let i = 0; i < n; i++) {
        const spin = frontSpin(i, n);
        expect(Math.abs(angleDiff(ringAngle(i, n) + spin, 0))).toBeLessThan(1e-9);
        const p = ringPoint(ringAngle(i, n) + spin, 100, 0);
        expect(p.x).toBeCloseTo(0, 9);
        expect(p.z).toBeCloseTo(100, 9);
        // The others keep their places around the ring, relative to it.
        for (let j = 0; j < n; j++) {
          expect(angleDiff(ringAngle(i, n) + spin, ringAngle(j, n) + spin)).toBeCloseTo(angleDiff(ringAngle(i, n), ringAngle(j, n)), 9);
        }
      }
    }
    // The first branch of an odd number is already at the front.
    expect(frontSpin(0, 3)).toBeCloseTo(0, 12);
  });

  it("sways without moving a branch off its ring", () => {
    const p = ringPoint(1.1, 120, 150);
    const q = rotate(p, 4 * (Math.PI / 180), 0, 150);
    expect(Math.hypot(q.x, q.z)).toBeCloseTo(120, 6);
    expect(q.y).toBeCloseTo(150, 6);
  });
});

describe("dragging the tree", () => {
  it("follows a small drag, then resists, and never turns or tips past its limits", () => {
    expect(soften(1, STEER.yaw)).toBeCloseTo(1, 2);
    expect(soften(500, STEER.yaw)).toBeLessThan(STEER.yaw);
    expect(soften(-500, STEER.yaw)).toBeGreaterThan(-STEER.yaw);
    expect(soften(40, STEER.yaw)).toBeGreaterThan(soften(30, STEER.yaw));
    for (const raw of [-900, -40, -3, 0, 3, 40, 900]) {
      const s = steerFor({ yaw: raw, pitch: raw });
      expect(Math.abs(s.yaw)).toBeLessThanOrEqual(STEER.yaw);
      expect(s.pitch).toBeLessThanOrEqual(STEER.pitchUp);
      expect(s.pitch).toBeGreaterThanOrEqual(-STEER.pitchDown);
    }
    // Strict: it can't be spun round.
    expect(STEER.yaw).toBeLessThanOrEqual(30);
  });

  it("keeps every screen on the stage, below the subject, and on the phone, however far it's dragged", () => {
    const DEG = Math.PI / 180;
    for (const width of [320, 375, 393, 430]) {
      for (const n of [1, 2, 3, 5, 8, 10]) {
        const g = stageLayout(width, 76, 14, 30, cardWidth(n));
        for (const yawD of [-(STEER.yaw + SWAY.yaw), 0, STEER.yaw + SWAY.yaw]) {
          for (const pitchD of [-(STEER.pitchDown + SWAY.pitch), 0, STEER.pitchUp + SWAY.pitch]) {
            const seen = (p: { x: number; y: number; z: number }) => project(rotate(p, yawD * DEG, RING.pitch + pitchD * DEG, g.trunk), g.view);
            // The subject box stays put: everything else moves under it.
            const lift = g.rootY - seen({ x: 0, y: 0, z: 0 }).y;
            for (let i = 0; i < n; i++) {
              const world = ringPoint(ringAngle(i, n), g.radius, g.trunk);
              const p = seen(world);
              const k = Math.max(RING.minCardScale, Math.min(RING.maxCardScale, project(rotate(world, 0, RING.pitch, g.trunk), g.view).scale));
              const half = { w: (cardWidth(n) * k) / 2, h: (RING.cardH * k) / 2 };
              expect(p.y + lift - half.h).toBeGreaterThan(g.rootY + 4);
              expect(p.y + lift + half.h).toBeLessThan(g.height - 28);
              expect(p.x - half.w).toBeGreaterThan(4);
              expect(p.x + half.w).toBeLessThan(width - 4);
            }
          }
        }
      }
    }
  });

  it("ends a branch where it meets its screen's edge", () => {
    expect(edgePoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 40, 20)).toEqual({ x: 80, y: 0 });
    expect(edgePoint({ x: 50, y: 0 }, { x: 50, y: 100 }, 40, 20)).toEqual({ x: 50, y: 90 });
    const p = edgePoint({ x: 0, y: 0 }, { x: 100, y: 100 }, 40, 20);
    expect(p.y).toBeCloseTo(90, 9);
    expect(p.x).toBeCloseTo(90, 9);
  });
});

describe("the tree's sway", () => {
  it("never tips more than 5 degrees, starts level, and loops without a jump", () => {
    let most = 0;
    for (let t = 0; t <= SWAY.loopSeconds; t += 0.05) {
      const a = swayAt(t);
      most = Math.max(most, Math.hypot(a.yaw, a.pitch));
    }
    expect(most).toBeLessThanOrEqual(5);
    expect(most).toBeGreaterThan(2);
    expect(swayAt(0)).toEqual({ yaw: 0, pitch: 0 });
    const end = swayAt(SWAY.loopSeconds);
    expect(Math.abs(end.yaw)).toBeLessThan(1e-9);
    expect(Math.abs(end.pitch)).toBeLessThan(1e-9);
  });

  it("is slow: a full sway takes several seconds", () => {
    expect(SWAY.yawSeconds).toBeGreaterThanOrEqual(8);
    expect(SWAY.pitchSeconds).toBeGreaterThanOrEqual(8);
    expect(SWAY.loopSeconds % SWAY.yawSeconds).toBe(0);
    expect(SWAY.loopSeconds % SWAY.pitchSeconds).toBe(0);
  });
});

describe("labels and progress", () => {
  it("uses the trust score rubric's bands", () => {
    expect([90, 75, 55, 35, 10].map((s) => scoreTone(s))).toEqual(["good", "ok", "caution", "warn", "bad"]);
    expect(scoreTone(90, "unverifiable")).toBe("neutral");
    expect(scoreText(50, "nothing_to_check")).toBe("–");
  });

  it("shows scores weighted upward, so 50 reads as 75", () => {
    expect([0, 12, 30, 50, 70, 85, 100].map((s) => scoreText(s))).toEqual(["0", "18", "45", "75", "85", "93", "100"]);
    expect([-5, 140, Number.NaN].map(shownScore)).toEqual([0, 100, 0]);
  });

  it("says how long ago in plain words", () => {
    const now = Date.parse("2026-11-26T12:00:00Z");
    expect(timeAgo("2026-11-26T11:59:30Z", now)).toBe("just now");
    // All Reviews: when each ran, in the phone's own time zone.
    const local = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo, d, h, mi).toISOString();
    expect(auditTime(local(2026, 11, 4, 21, 8), now)).toBe("Dec 4, 9:08 PM");
    expect(auditTime(local(2026, 0, 2, 0, 5), now)).toBe("Jan 2, 12:05 AM");
    expect(auditTime(local(2025, 6, 9, 12, 30), now)).toBe("Jul 9, 2025, 12:30 PM");
    expect(auditTime("nonsense", now)).toBe("");
    // HQ's one-line rows: "12/09 5:34pm".
    expect(rowTime(local(2026, 11, 9, 17, 34))).toBe("12/09 5:34pm");
    expect(rowTime(local(2026, 0, 2, 0, 5))).toBe("01/02 12:05am");
    expect(rowTime(local(2026, 6, 9, 12, 30))).toBe("07/09 12:30pm");
    expect(rowTime("nonsense")).toBe("");
    expect(timeAgo("2026-11-26T11:15:00Z", now)).toBe("45 min ago");
    expect(timeAgo("2026-11-25T12:00:00Z", now)).toBe("1 day ago");
  });

  it("turns job events into readable steps without repeats", () => {
    const at = "2026-11-26T12:00:00Z";
    const events: JobEvent[] = [
      { type: "progress", at, event: { type: "status", message: "Preparing evidence" } },
      { type: "progress", at, event: { type: "thinking" } },
      { type: "progress", at, event: { type: "thinking" } },
      { type: "progress", at, event: { type: "search", query: "shark highway" } },
      { type: "progress", at, event: { type: "results", count: 4 } },
      { type: "progress", at, event: { type: "fetch", url: "https://www.snopes.com/x" } },
    ];
    expect(stepsFrom(events).map((s) => s.text)).toEqual(["Preparing evidence", "Reading the material", "Searched: “shark highway”", "Reading snopes.com"]);
  });
});

describe("starry sky", () => {
  it("drifts up behind HQ's list as it scrolls, far slower than the list, near stars faster, and wraps round", () => {
    const tile = 1000;
    expect(scrollShift(0, tile, 1)).toBe(0);
    expect(scrollShift(100, tile, 1)).toBeCloseTo(-100 * SKY.scroll[1]!);
    expect(scrollShift(100, tile, 2)).toBeLessThan(scrollShift(100, tile, 1));
    expect(scrollShift(100, tile, 1)).toBeLessThan(scrollShift(100, tile, 0));
    expect(-scrollShift(100, tile, 2)).toBeLessThan(100);
    // However far it scrolls, or pulled down past the top, the layer stays drawable: two copies, one above the other, cover the screen.
    for (const y of [-300, -1, 5_000, 123_456]) {
      const shift = scrollShift(y, tile, 2);
      expect(shift).toBeLessThanOrEqual(0);
      expect(shift).toBeGreaterThan(-tile);
    }
    expect(scrollShift(-100, tile, 1)).toBeCloseTo(100 * SKY.scroll[1]! - tile);
  });

  it("places the same stars every time, inside the sky", () => {
    const a = makeStars(390, 800);
    expect(makeStars(390, 800)).toEqual(a);
    expect(a.length).toBeGreaterThan(60);
    expect(a.length).toBeLessThanOrEqual(SKY.max);
    for (const s of a) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(1);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThan(1);
      expect(s.group).toBeLessThan(SKY.groups);
    }
    // Mostly faint, small stars, with a few bright ones.
    const bright = a.filter((s) => s.glow).length;
    expect(bright).toBeGreaterThan(0);
    expect(bright).toBeLessThan(a.length / 3);
    // Stars at every depth, the bright ones nearest.
    for (const layer of [0, 1, 2]) expect(a.some((s) => s.layer === layer)).toBe(true);
    expect(a.filter((s) => s.glow).every((s) => s.layer === 2)).toBe(true);
  });

  it("turns with the tree: the stars behind it sweep the other way, near ones faster", () => {
    const w = 390;
    expect(skyShift(0, 0, w, 1)).toEqual({ x: 0, y: 0 });
    // The front of the tree moves right a little: the stars behind it move left, near ones most.
    const far = skyShift(0.2, 0, w, 0).x;
    const mid = skyShift(0.2, 0, w, 1).x;
    const near = skyShift(0.2, 0, w, 2).x;
    expect(mid).toBeCloseTo(-0.2 * SKY.turn * w);
    expect(near).toBeLessThan(mid);
    expect(mid).toBeLessThan(far);
    expect(far).toBeLessThan(0);
    // Turning the other way moves them right, which wraps round to just under a screen width left.
    expect(skyShift(-0.2, 0, w, 1).x).toBeCloseTo(0.2 * SKY.turn * w - w);
    // However far the ring has turned (branch after branch), the layer stays drawable: two copies cover the screen.
    for (const turn of [-40, -2.1, 2.1, 7, 123.4]) {
      const x = skyShift(turn, 0, w, 2).x;
      expect(x).toBeGreaterThanOrEqual(-w);
      expect(x).toBeLessThanOrEqual(0);
    }
    // Tipping the front down lifts the stars, but never past the sky's edge.
    expect(skyShift(0, 0.1, w, 1).y).toBeCloseTo(-0.1 * SKY.turn * w);
    expect(skyShift(0, 5, w, 2).y).toBe(-SKY.margin * w);
    expect(skyShift(0, -5, w, 2).y).toBe(SKY.margin * w);
  });

  it("passes the tree's turn on to the sky", () => {
    const sky = createSky();
    const heard: Array<[number, number]> = [];
    const stop = sky.subscribe((t, p) => heard.push([t, p]));
    sky.set(0.5, 0.1);
    sky.set(0.5, 0.1); // unchanged: not repeated
    stop();
    sky.set(1, 0);
    expect(heard).toEqual([
      [0, 0],
      [0.5, 0.1],
    ]);
  });
});
